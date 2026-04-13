// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title VaultManager
 * @notice USDC collateral vault for ArcPerpX.
 *         Handles deposits, withdrawals (24-hour cooldown), insurance fund,
 *         and cross/isolated margin modes.
 */
contract VaultManager is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // -----------------------------------------------------------------------
    // Constants
    // -----------------------------------------------------------------------

    /// @dev USDC has 6 decimals
    uint256 public constant USDC_DECIMALS = 6;
    /// @dev 24-hour withdrawal cooldown
    uint256 public constant WITHDRAWAL_COOLDOWN = 24 hours;
    /// @dev Insurance fund share of collected fees in basis points (2% = 200)
    uint256 public constant INSURANCE_FUND_BPS = 200;
    uint256 public constant BPS_DENOMINATOR = 10_000;
    /// @dev Minimum deposit amount: 1 USDC
    uint256 public constant MIN_DEPOSIT = 1e6;

    // -----------------------------------------------------------------------
    // Enums
    // -----------------------------------------------------------------------

    enum MarginMode {
        CrossMargin,
        IsolatedMargin
    }

    // -----------------------------------------------------------------------
    // State
    // -----------------------------------------------------------------------

    IERC20 public immutable usdc;

    /// @dev Authorized PerpEngine contract
    address public perpEngine;

    /// @dev user => available USDC balance (6 decimals)
    mapping(address => uint256) public userBalance;

    /// @dev user => locked collateral (in active positions)
    mapping(address => uint256) public userLockedBalance;

    /// @dev user => margin mode
    mapping(address => MarginMode) public userMarginMode;

    /// @dev user => last withdrawal timestamp
    mapping(address => uint256) public lastWithdrawTime;

    /// @dev Total insurance fund balance (6 decimals)
    uint256 public insuranceFund;

    /// @dev Total protocol fees collected (6 decimals)
    uint256 public totalFeesCollected;

    // -----------------------------------------------------------------------
    // Events
    // -----------------------------------------------------------------------

    event Deposited(address indexed user, uint256 amount, uint256 newBalance);
    event Withdrawn(address indexed user, uint256 amount, uint256 remainingBalance);
    event InsuranceFundUpdated(uint256 newTotal, uint256 addedAmount);
    event MarginModeChanged(address indexed user, MarginMode newMode);
    event PerpEngineSet(address indexed perpEngine);
    event CollateralLocked(address indexed user, uint256 amount);
    event CollateralReleased(address indexed user, uint256 amount);
    event FeesCollected(uint256 feeAmount, uint256 insuranceShare);

    // -----------------------------------------------------------------------
    // Modifiers
    // -----------------------------------------------------------------------

    modifier onlyPerpEngine() {
        require(msg.sender == perpEngine, "VaultManager: not PerpEngine");
        _;
    }

    // -----------------------------------------------------------------------
    // Constructor
    // -----------------------------------------------------------------------

    constructor(address _usdc) Ownable(msg.sender) {
        require(_usdc != address(0), "VaultManager: zero usdc");
        usdc = IERC20(_usdc);
    }

    // -----------------------------------------------------------------------
    // Owner functions
    // -----------------------------------------------------------------------

    /**
     * @notice Set the authorized PerpEngine address.
     */
    function setPerpEngine(address _perpEngine) external onlyOwner {
        require(_perpEngine != address(0), "VaultManager: zero address");
        perpEngine = _perpEngine;
        emit PerpEngineSet(_perpEngine);
    }

    /**
     * @notice Owner can withdraw from the insurance fund for payouts.
     */
    function withdrawInsuranceFund(address recipient, uint256 amount) external onlyOwner {
        require(recipient != address(0), "VaultManager: zero recipient");
        require(amount <= insuranceFund, "VaultManager: insufficient insurance fund");
        insuranceFund -= amount;
        usdc.safeTransfer(recipient, amount);
        emit InsuranceFundUpdated(insuranceFund, 0);
    }

    // -----------------------------------------------------------------------
    // User functions
    // -----------------------------------------------------------------------

    /**
     * @notice Deposit USDC collateral into the vault.
     * @param amount Amount of USDC to deposit (6 decimals)
     */
    function deposit(uint256 amount) external nonReentrant {
        require(amount >= MIN_DEPOSIT, "VaultManager: below min deposit");
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        userBalance[msg.sender] += amount;
        emit Deposited(msg.sender, amount, userBalance[msg.sender]);
    }

    /**
     * @notice Withdraw USDC from the vault. Subject to 24-hour cooldown.
     * @param amount Amount to withdraw (6 decimals)
     */
    function withdraw(uint256 amount) external nonReentrant {
        require(amount > 0, "VaultManager: zero amount");
        require(
            block.timestamp >= lastWithdrawTime[msg.sender] + WITHDRAWAL_COOLDOWN,
            "VaultManager: cooldown active"
        );
        require(userBalance[msg.sender] >= amount, "VaultManager: insufficient balance");

        userBalance[msg.sender] -= amount;
        lastWithdrawTime[msg.sender] = block.timestamp;

        usdc.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount, userBalance[msg.sender]);
    }

    /**
     * @notice Set margin mode for the caller.
     */
    function setMarginMode(MarginMode mode) external {
        userMarginMode[msg.sender] = mode;
        emit MarginModeChanged(msg.sender, mode);
    }

    // -----------------------------------------------------------------------
    // PerpEngine-only functions
    // -----------------------------------------------------------------------

    /**
     * @notice Lock collateral when a position is opened.
     *         Moves funds from free balance to locked balance.
     */
    function lockCollateral(address user, uint256 amount) external onlyPerpEngine {
        require(userBalance[user] >= amount, "VaultManager: insufficient balance");
        userBalance[user] -= amount;
        userLockedBalance[user] += amount;
        emit CollateralLocked(user, amount);
    }

    /**
     * @notice Release collateral when a position is closed (return to free balance).
     */
    function releaseCollateral(address user, uint256 amount) external onlyPerpEngine {
        // Allow releasing to address(this) (protocol) for loss/insurance scenarios
        if (user == address(this)) {
            // Losses stay in vault as protocol reserves / insurance
            // Reduce locked balance tracking from last user that had it — no-op here
            return;
        }
        require(userLockedBalance[user] >= amount, "VaultManager: insufficient locked");
        userLockedBalance[user] -= amount;
        userBalance[user] += amount;
        emit CollateralReleased(user, amount);
    }

    /**
     * @notice Transfer collateral between accounts (e.g., profit payouts or liquidation rewards).
     */
    function transferCollateral(address from, address to, uint256 amount)
        external
        onlyPerpEngine
    {
        if (from == address(this)) {
            // Protocol paying out profit: draw from vault reserves
            require(
                usdc.balanceOf(address(this)) >= amount,
                "VaultManager: insufficient reserves"
            );
            userBalance[to] += amount;
        } else {
            require(userLockedBalance[from] >= amount, "VaultManager: insufficient locked");
            userLockedBalance[from] -= amount;
            userBalance[to] += amount;
        }
    }

    /**
     * @notice Collect protocol fees and route 2% to the insurance fund.
     * @param feeAmount Total fee amount (6 decimals)
     */
    function collectFees(uint256 feeAmount) external onlyPerpEngine {
        require(feeAmount > 0, "VaultManager: zero fee");
        uint256 insuranceShare = (feeAmount * INSURANCE_FUND_BPS) / BPS_DENOMINATOR;
        insuranceFund += insuranceShare;
        totalFeesCollected += feeAmount;
        emit FeesCollected(feeAmount, insuranceShare);
        emit InsuranceFundUpdated(insuranceFund, insuranceShare);
    }

    // -----------------------------------------------------------------------
    // View functions
    // -----------------------------------------------------------------------

    /**
     * @notice Returns the total available (free) balance for a user.
     */
    function getUserBalance(address user) external view returns (uint256) {
        return userBalance[user];
    }

    /**
     * @notice Returns the locked balance for a user.
     */
    function getUserLockedBalance(address user) external view returns (uint256) {
        return userLockedBalance[user];
    }

    /**
     * @notice Returns total equity (free + locked) for a user.
     */
    function getUserTotalEquity(address user) external view returns (uint256) {
        return userBalance[user] + userLockedBalance[user];
    }

    /**
     * @notice Returns time remaining on withdrawal cooldown (0 if eligible).
     */
    function withdrawalCooldownRemaining(address user) external view returns (uint256) {
        uint256 unlockTime = lastWithdrawTime[user] + WITHDRAWAL_COOLDOWN;
        if (block.timestamp >= unlockTime) return 0;
        return unlockTime - block.timestamp;
    }

    /**
     * @notice Returns whether the user is in cross-margin mode.
     */
    function isCrossMargin(address user) external view returns (bool) {
        return userMarginMode[user] == MarginMode.CrossMargin;
    }
}
