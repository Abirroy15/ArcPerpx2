// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MockUSDC
 * @notice A simple ERC-20 mock for USDC on testnet.
 *         Anyone can mint up to 10,000 USDC per call.
 *         Uses 6 decimals to match real USDC.
 */
contract MockUSDC is ERC20, Ownable {
    /// @dev Maximum amount a user can mint per transaction: 10,000 USDC (6 decimals)
    uint256 public constant MAX_MINT_PER_TX = 10_000 * 1e6;

    /// @dev Maximum total supply cap: 1 billion USDC
    uint256 public constant MAX_SUPPLY = 1_000_000_000 * 1e6;

    event Minted(address indexed recipient, uint256 amount);

    constructor() ERC20("Mock USD Coin", "USDC") Ownable(msg.sender) {
        // Mint initial supply to deployer for liquidity seeding
        _mint(msg.sender, 1_000_000 * 1e6);
    }

    /**
     * @notice Returns the number of decimals (6, matching real USDC).
     */
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /**
     * @notice Anyone can call this to mint up to 10,000 USDC to any address.
     *         Designed for testnet faucet use.
     * @param to     Recipient address
     * @param amount Amount to mint in USDC base units (max 10,000 * 1e6)
     */
    function mint(address to, uint256 amount) external {
        require(to != address(0), "MockUSDC: zero address");
        require(amount > 0, "MockUSDC: zero amount");
        require(amount <= MAX_MINT_PER_TX, "MockUSDC: exceeds per-tx cap");
        require(totalSupply() + amount <= MAX_SUPPLY, "MockUSDC: exceeds max supply");
        _mint(to, amount);
        emit Minted(to, amount);
    }

    /**
     * @notice Owner can mint arbitrary amounts for test liquidity pools.
     */
    function ownerMint(address to, uint256 amount) external onlyOwner {
        require(to != address(0), "MockUSDC: zero address");
        require(totalSupply() + amount <= MAX_SUPPLY, "MockUSDC: exceeds max supply");
        _mint(to, amount);
        emit Minted(to, amount);
    }
}
