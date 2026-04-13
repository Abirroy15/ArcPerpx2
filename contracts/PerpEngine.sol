// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

interface IPriceOracle {
    /// @notice Returns the mark price for a given market (18 decimals)
    function getMarkPrice(bytes32 market) external view returns (uint256);

    /// @notice Returns the index price for a given market (18 decimals)
    function getIndexPrice(bytes32 market) external view returns (uint256);
}

interface IVaultManager {
    function lockCollateral(address user, uint256 amount) external;
    function releaseCollateral(address user, uint256 amount) external;
    function transferCollateral(address from, address to, uint256 amount) external;
    function getUserBalance(address user) external view returns (uint256);
}

// ---------------------------------------------------------------------------
// PerpEngine
// ---------------------------------------------------------------------------

/**
 * @title PerpEngine
 * @notice Core perpetual trading engine for ArcPerpX DEX.
 *         Supports Long & Short positions, 1x-50x leverage, funding rates,
 *         liquidations, and PnL tracking.
 */
contract PerpEngine is Ownable, ReentrancyGuard {
    // -----------------------------------------------------------------------
    // Constants
    // -----------------------------------------------------------------------

    uint256 public constant MAX_LEVERAGE = 50;
    uint256 public constant MIN_LEVERAGE = 1;
    /// @dev Maintenance margin ratio in basis points (500 = 5%)
    uint256 public constant DEFAULT_MAINTENANCE_MARGIN_BPS = 500;
    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant PRECISION = 1e18;
    /// @dev Funding epoch = 8 hours in seconds
    uint256 public constant FUNDING_EPOCH = 8 hours;
    /// @dev Maximum funding rate per epoch in basis points (±0.1% = 10 bps)
    uint256 public constant MAX_FUNDING_RATE_BPS = 10;

    // -----------------------------------------------------------------------
    // Enums
    // -----------------------------------------------------------------------

    enum Direction {
        Long,
        Short
    }

    enum PositionStatus {
        Open,
        Closed,
        Liquidated
    }

    // -----------------------------------------------------------------------
    // Structs
    // -----------------------------------------------------------------------

    struct Position {
        bytes32 market;
        address trader;
        Direction direction;
        PositionStatus status;
        /// @dev Notional size in USD (18 decimals)
        uint256 sizeUSD;
        /// @dev Collateral locked (6 decimals — USDC)
        uint256 collateral;
        /// @dev Leverage multiplier (1–50)
        uint256 leverage;
        /// @dev Average entry price (18 decimals)
        uint256 entryPrice;
        /// @dev Cumulative funding index at entry
        int256 entryFundingIndex;
        /// @dev Realized PnL accumulated over partial closes (6 decimals)
        int256 realizedPnl;
        uint256 openTimestamp;
        uint256 closeTimestamp;
        /// @dev Unique position id
        uint256 id;
    }

    struct Market {
        bytes32 id;
        string symbol;
        bool active;
        /// @dev Maintenance margin override in BPS; 0 = use default
        uint256 maintenanceMarginBps;
        /// @dev Maximum open interest allowed (18 decimals)
        uint256 maxOpenInterest;
        /// @dev Current long open interest (18 decimals)
        uint256 longOpenInterest;
        /// @dev Current short open interest (18 decimals)
        uint256 shortOpenInterest;
        /// @dev Cumulative funding index (signed, 18 decimals)
        int256 cumulativeFundingIndex;
        /// @dev Last funding rate applied (signed, 18 decimals)
        int256 lastFundingRate;
        /// @dev Timestamp of last funding update
        uint256 lastFundingTime;
    }

    // -----------------------------------------------------------------------
    // State
    // -----------------------------------------------------------------------

    IPriceOracle public priceOracle;
    IVaultManager public vaultManager;

    /// @dev Global position counter
    uint256 public nextPositionId;

    /// @dev positionId => Position
    mapping(uint256 => Position) public positions;

    /// @dev user => market => array of open positionIds
    mapping(address => mapping(bytes32 => uint256[])) public userMarketPositions;

    /// @dev All registered markets
    mapping(bytes32 => Market) public markets;
    bytes32[] public marketList;

    // -----------------------------------------------------------------------
    // Events
    // -----------------------------------------------------------------------

    event PositionOpened(
        uint256 indexed positionId,
        address indexed trader,
        bytes32 indexed market,
        Direction direction,
        uint256 sizeUSD,
        uint256 collateral,
        uint256 leverage,
        uint256 entryPrice
    );

    event PositionClosed(
        uint256 indexed positionId,
        address indexed trader,
        bytes32 indexed market,
        int256 realizedPnl,
        uint256 exitPrice
    );

    event PositionLiquidated(
        uint256 indexed positionId,
        address indexed trader,
        bytes32 indexed market,
        address liquidator,
        uint256 exitPrice,
        int256 pnl
    );

    event FundingRateUpdated(
        bytes32 indexed market,
        int256 fundingRate,
        int256 cumulativeFundingIndex,
        uint256 timestamp
    );

    event MarketAdded(bytes32 indexed marketId, string symbol);
    event MarketStatusChanged(bytes32 indexed marketId, bool active);
    event OracleUpdated(address indexed newOracle);
    event VaultManagerUpdated(address indexed newVaultManager);

    // -----------------------------------------------------------------------
    // Constructor
    // -----------------------------------------------------------------------

    constructor(address _vaultManager) Ownable(msg.sender) {
        require(_vaultManager != address(0), "PerpEngine: zero vault");
        vaultManager = IVaultManager(_vaultManager);

        // Pre-register default markets
        _addMarket("BTC", keccak256("BTC"), 500, 500_000_000 * PRECISION);
        _addMarket("ETH", keccak256("ETH"), 500, 200_000_000 * PRECISION);
        _addMarket("SOL", keccak256("SOL"), 500, 50_000_000 * PRECISION);
        _addMarket("ARB", keccak256("ARB"), 500, 20_000_000 * PRECISION);
    }

    // -----------------------------------------------------------------------
    // Owner functions
    // -----------------------------------------------------------------------

    function setPriceOracle(address _oracle) external onlyOwner {
        require(_oracle != address(0), "PerpEngine: zero oracle");
        priceOracle = IPriceOracle(_oracle);
        emit OracleUpdated(_oracle);
    }

    function setVaultManager(address _vaultManager) external onlyOwner {
        require(_vaultManager != address(0), "PerpEngine: zero vault");
        vaultManager = IVaultManager(_vaultManager);
        emit VaultManagerUpdated(_vaultManager);
    }

    function addMarket(
        string calldata symbol,
        bytes32 marketId,
        uint256 maintenanceMarginBps,
        uint256 maxOpenInterest
    ) external onlyOwner {
        _addMarket(symbol, marketId, maintenanceMarginBps, maxOpenInterest);
    }

    function setMarketActive(bytes32 marketId, bool active) external onlyOwner {
        require(markets[marketId].id != bytes32(0), "PerpEngine: unknown market");
        markets[marketId].active = active;
        emit MarketStatusChanged(marketId, active);
    }

    function setMaintenanceMargin(bytes32 marketId, uint256 maintenanceMarginBps) external onlyOwner {
        require(markets[marketId].id != bytes32(0), "PerpEngine: unknown market");
        require(maintenanceMarginBps <= 2000, "PerpEngine: margin too high");
        markets[marketId].maintenanceMarginBps = maintenanceMarginBps;
    }

    // -----------------------------------------------------------------------
    // Core trading functions
    // -----------------------------------------------------------------------

    /**
     * @notice Open a new perpetual position.
     * @param marketId  Market identifier (e.g. keccak256("BTC"))
     * @param direction Long or Short
     * @param collateral Amount of USDC collateral (6 decimals)
     * @param leverage  Leverage multiplier (1–50)
     */
    function openPosition(
        bytes32 marketId,
        Direction direction,
        uint256 collateral,
        uint256 leverage
    ) external nonReentrant returns (uint256 positionId) {
        Market storage mkt = markets[marketId];
        require(mkt.active, "PerpEngine: market inactive");
        require(leverage >= MIN_LEVERAGE && leverage <= MAX_LEVERAGE, "PerpEngine: invalid leverage");
        require(collateral > 0, "PerpEngine: zero collateral");
        require(address(priceOracle) != address(0), "PerpEngine: oracle not set");

        // Accrue funding before opening
        _updateFundingRate(marketId);

        uint256 markPrice = priceOracle.getMarkPrice(marketId);
        require(markPrice > 0, "PerpEngine: invalid price");

        // sizeUSD = collateral (scaled to 18 decimals) * leverage
        // collateral is 6 decimals; convert to 18
        uint256 collateral18 = collateral * 1e12;
        uint256 sizeUSD = collateral18 * leverage;

        // Check open-interest cap
        if (direction == Direction.Long) {
            require(
                mkt.longOpenInterest + sizeUSD <= mkt.maxOpenInterest,
                "PerpEngine: OI cap reached"
            );
            mkt.longOpenInterest += sizeUSD;
        } else {
            require(
                mkt.shortOpenInterest + sizeUSD <= mkt.maxOpenInterest,
                "PerpEngine: OI cap reached"
            );
            mkt.shortOpenInterest += sizeUSD;
        }

        // Lock collateral in vault
        vaultManager.lockCollateral(msg.sender, collateral);

        positionId = ++nextPositionId;
        positions[positionId] = Position({
            market: marketId,
            trader: msg.sender,
            direction: direction,
            status: PositionStatus.Open,
            sizeUSD: sizeUSD,
            collateral: collateral,
            leverage: leverage,
            entryPrice: markPrice,
            entryFundingIndex: mkt.cumulativeFundingIndex,
            realizedPnl: 0,
            openTimestamp: block.timestamp,
            closeTimestamp: 0,
            id: positionId
        });

        userMarketPositions[msg.sender][marketId].push(positionId);

        emit PositionOpened(
            positionId,
            msg.sender,
            marketId,
            direction,
            sizeUSD,
            collateral,
            leverage,
            markPrice
        );
    }

    /**
     * @notice Close an open position fully.
     * @param positionId ID of the position to close
     */
    function closePosition(uint256 positionId) external nonReentrant {
        Position storage pos = positions[positionId];
        require(pos.trader == msg.sender, "PerpEngine: not owner");
        require(pos.status == PositionStatus.Open, "PerpEngine: not open");

        _updateFundingRate(pos.market);

        uint256 exitPrice = priceOracle.getMarkPrice(pos.market);
        require(exitPrice > 0, "PerpEngine: invalid price");

        int256 pnl = _calculatePnl(pos, exitPrice);
        int256 fundingPnl = _calculateFundingPnl(pos);
        int256 totalPnl = pnl + fundingPnl;

        _closePositionInternal(pos, exitPrice, totalPnl);

        emit PositionClosed(positionId, msg.sender, pos.market, totalPnl, exitPrice);
    }

    /**
     * @notice Liquidate an under-margined position.
     * @param positionId ID of the position to liquidate
     */
    function liquidatePosition(uint256 positionId) external nonReentrant {
        Position storage pos = positions[positionId];
        require(pos.status == PositionStatus.Open, "PerpEngine: not open");

        _updateFundingRate(pos.market);

        uint256 markPrice = priceOracle.getMarkPrice(pos.market);
        require(markPrice > 0, "PerpEngine: invalid price");

        require(_isLiquidatable(pos, markPrice), "PerpEngine: not liquidatable");

        int256 pnl = _calculatePnl(pos, markPrice);
        int256 fundingPnl = _calculateFundingPnl(pos);
        int256 totalPnl = pnl + fundingPnl;

        // Liquidator receives 0.5% of position notional as reward
        uint256 liquidatorReward = (pos.sizeUSD / 200) / 1e12; // convert to 6 decimals

        _closePositionInternal(pos, markPrice, totalPnl);
        pos.status = PositionStatus.Liquidated;

        // Pay liquidator from remaining collateral if solvent
        uint256 collateral6 = pos.collateral;
        if (totalPnl >= 0) {
            uint256 extra = uint256(totalPnl) / 1e12;
            uint256 available = collateral6 + extra;
            uint256 reward = liquidatorReward < available ? liquidatorReward : available;
            if (reward > 0) {
                vaultManager.transferCollateral(address(this), msg.sender, reward);
            }
        }

        emit PositionLiquidated(positionId, pos.trader, pos.market, msg.sender, markPrice, totalPnl);
    }

    // -----------------------------------------------------------------------
    // Funding rate
    // -----------------------------------------------------------------------

    /**
     * @notice Manually trigger a funding rate update for a market.
     */
    function updateFundingRate(bytes32 marketId) external {
        require(markets[marketId].id != bytes32(0), "PerpEngine: unknown market");
        _updateFundingRate(marketId);
    }

    // -----------------------------------------------------------------------
    // View functions
    // -----------------------------------------------------------------------

    function getUnrealizedPnl(uint256 positionId) external view returns (int256) {
        Position storage pos = positions[positionId];
        require(pos.status == PositionStatus.Open, "PerpEngine: not open");
        require(address(priceOracle) != address(0), "PerpEngine: oracle not set");
        uint256 markPrice = priceOracle.getMarkPrice(pos.market);
        return _calculatePnl(pos, markPrice) + _calculateFundingPnl(pos);
    }

    function getMarginRatio(uint256 positionId) external view returns (uint256) {
        Position storage pos = positions[positionId];
        require(pos.status == PositionStatus.Open, "PerpEngine: not open");
        uint256 markPrice = priceOracle.getMarkPrice(pos.market);
        return _getMarginRatioBps(pos, markPrice);
    }

    function isLiquidatable(uint256 positionId) external view returns (bool) {
        Position storage pos = positions[positionId];
        if (pos.status != PositionStatus.Open) return false;
        uint256 markPrice = priceOracle.getMarkPrice(pos.market);
        return _isLiquidatable(pos, markPrice);
    }

    function getUserPositions(address user, bytes32 marketId)
        external
        view
        returns (uint256[] memory)
    {
        return userMarketPositions[user][marketId];
    }

    function getMarketCount() external view returns (uint256) {
        return marketList.length;
    }

    // -----------------------------------------------------------------------
    // Internal helpers
    // -----------------------------------------------------------------------

    function _addMarket(
        string memory symbol,
        bytes32 marketId,
        uint256 maintenanceMarginBps,
        uint256 maxOpenInterest
    ) internal {
        require(markets[marketId].id == bytes32(0), "PerpEngine: market exists");
        markets[marketId] = Market({
            id: marketId,
            symbol: symbol,
            active: true,
            maintenanceMarginBps: maintenanceMarginBps,
            maxOpenInterest: maxOpenInterest,
            longOpenInterest: 0,
            shortOpenInterest: 0,
            cumulativeFundingIndex: 0,
            lastFundingRate: 0,
            lastFundingTime: block.timestamp
        });
        marketList.push(marketId);
        emit MarketAdded(marketId, symbol);
    }

    /**
     * @dev Calculate price-based PnL (18-decimal precision, then expressed in USDC 6 dec).
     *      Returns signed 6-decimal int256.
     */
    function _calculatePnl(Position storage pos, uint256 currentPrice)
        internal
        view
        returns (int256)
    {
        // priceDelta: signed 18-decimal
        int256 priceDelta = int256(currentPrice) - int256(pos.entryPrice);
        if (pos.direction == Direction.Short) {
            priceDelta = -priceDelta;
        }
        // sizeUSD is 18 decimals; result is 18 dec * 18 dec / 18 dec = 18 dec
        // then divide by entryPrice to get USD pnl in 18 dec, then /1e12 to 6 dec
        int256 pnl18 = (priceDelta * int256(pos.sizeUSD)) / int256(pos.entryPrice);
        return pnl18 / 1e12; // 6 decimals
    }

    /**
     * @dev Calculate funding PnL in 6-decimal USD.
     */
    function _calculateFundingPnl(Position storage pos)
        internal
        view
        returns (int256)
    {
        Market storage mkt = markets[pos.market];
        int256 fundingDelta = mkt.cumulativeFundingIndex - pos.entryFundingIndex;
        // fundingDelta is in 18 dec rate; multiply by sizeUSD (18 dec) / PRECISION
        int256 fundingPnl18 = (fundingDelta * int256(pos.sizeUSD)) / int256(PRECISION);
        if (pos.direction == Direction.Long) {
            // Longs pay when funding is positive
            fundingPnl18 = -fundingPnl18;
        }
        return fundingPnl18 / 1e12; // 6 decimals
    }

    function _getMarginRatioBps(Position storage pos, uint256 markPrice)
        internal
        view
        returns (uint256)
    {
        int256 pnl = _calculatePnl(pos, markPrice) + _calculateFundingPnl(pos);
        int256 equity = int256(pos.collateral) + pnl;
        if (equity <= 0) return 0;
        // marginRatio = equity / (sizeUSD in 6 dec) * BPS_DENOMINATOR
        uint256 sizeUSD6 = pos.sizeUSD / 1e12;
        if (sizeUSD6 == 0) return BPS_DENOMINATOR;
        return (uint256(equity) * BPS_DENOMINATOR) / sizeUSD6;
    }

    function _isLiquidatable(Position storage pos, uint256 markPrice)
        internal
        view
        returns (bool)
    {
        Market storage mkt = markets[pos.market];
        uint256 maintenanceBps = mkt.maintenanceMarginBps == 0
            ? DEFAULT_MAINTENANCE_MARGIN_BPS
            : mkt.maintenanceMarginBps;
        uint256 marginRatio = _getMarginRatioBps(pos, markPrice);
        return marginRatio < maintenanceBps;
    }

    function _closePositionInternal(
        Position storage pos,
        uint256 exitPrice,
        int256 totalPnl
    ) internal {
        Market storage mkt = markets[pos.market];

        // Reduce open interest
        if (pos.direction == Direction.Long) {
            mkt.longOpenInterest = mkt.longOpenInterest > pos.sizeUSD
                ? mkt.longOpenInterest - pos.sizeUSD
                : 0;
        } else {
            mkt.shortOpenInterest = mkt.shortOpenInterest > pos.sizeUSD
                ? mkt.shortOpenInterest - pos.sizeUSD
                : 0;
        }

        // Settle PnL: release collateral ± profit/loss
        uint256 collateral = pos.collateral;
        if (totalPnl >= 0) {
            uint256 profit6 = uint256(totalPnl);
            vaultManager.releaseCollateral(pos.trader, collateral);
            if (profit6 > 0) {
                // Transfer profit from protocol reserves (vault)
                vaultManager.transferCollateral(address(this), pos.trader, profit6);
            }
        } else {
            uint256 loss6 = uint256(-totalPnl);
            if (loss6 >= collateral) {
                // Full collateral loss — send all to vault/insurance
                vaultManager.releaseCollateral(address(this), collateral);
            } else {
                uint256 returnAmount = collateral - loss6;
                vaultManager.releaseCollateral(pos.trader, returnAmount);
                vaultManager.releaseCollateral(address(this), loss6);
            }
        }

        pos.realizedPnl = totalPnl;
        pos.status = PositionStatus.Closed;
        pos.closeTimestamp = block.timestamp;

        // Remove from user's open position list
        _removeUserPosition(pos.trader, pos.market, pos.id);
    }

    function _updateFundingRate(bytes32 marketId) internal {
        Market storage mkt = markets[marketId];
        uint256 elapsed = block.timestamp - mkt.lastFundingTime;
        if (elapsed < FUNDING_EPOCH) return;

        uint256 epochs = elapsed / FUNDING_EPOCH;

        // Funding rate is proportional to OI imbalance
        // rate = (longOI - shortOI) / (longOI + shortOI) * MAX_FUNDING_RATE_BPS
        int256 newRate = 0;
        uint256 totalOI = mkt.longOpenInterest + mkt.shortOpenInterest;
        if (totalOI > 0) {
            int256 imbalance = int256(mkt.longOpenInterest) - int256(mkt.shortOpenInterest);
            // Scale to MAX_FUNDING_RATE_BPS in PRECISION units
            newRate = (imbalance * int256(MAX_FUNDING_RATE_BPS) * int256(PRECISION))
                / (int256(totalOI) * int256(BPS_DENOMINATOR));
        }

        // Accumulate over epochs
        mkt.cumulativeFundingIndex += newRate * int256(epochs);
        mkt.lastFundingRate = newRate;
        mkt.lastFundingTime += epochs * FUNDING_EPOCH;

        emit FundingRateUpdated(marketId, newRate, mkt.cumulativeFundingIndex, block.timestamp);
    }

    function _removeUserPosition(
        address user,
        bytes32 marketId,
        uint256 positionId
    ) internal {
        uint256[] storage ids = userMarketPositions[user][marketId];
        uint256 len = ids.length;
        for (uint256 i = 0; i < len; i++) {
            if (ids[i] == positionId) {
                ids[i] = ids[len - 1];
                ids.pop();
                break;
            }
        }
    }
}
