// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title StrategyRegistry
 * @notice On-chain automated trading strategy storage and execution registry
 *         for ArcPerpX. Whitelisted agents execute strategies on behalf of users.
 */
contract StrategyRegistry is Ownable, ReentrancyGuard {
    // -----------------------------------------------------------------------
    // Enums
    // -----------------------------------------------------------------------

    enum TriggerType {
        PriceCross,         // 0
        RSI,                // 1
        MovingAverage,      // 2
        FundingRate,        // 3
        PnLTarget,          // 4
        TimeBased,          // 5
        VolumePike,         // 6
        NewsSentiment,      // 7
        WhaleMovement,      // 8
        LiquidationCascade  // 9
    }

    enum ActionType {
        OpenLong,           // 0
        OpenShort,          // 1
        ClosePosition,      // 2
        AddCollateral,      // 3
        ReduceCollateral,   // 4
        SetTPSL,            // 5
        Hedge,              // 6
        Notify              // 7
    }

    // -----------------------------------------------------------------------
    // Structs
    // -----------------------------------------------------------------------

    struct Strategy {
        uint256 id;
        address owner;
        string name;
        TriggerType triggerType;
        /// @dev Trigger threshold value (interpretation depends on TriggerType)
        int256 triggerValue;
        ActionType action;
        /// @dev ABI-encoded action parameters
        bytes actionParams;
        /// @dev Maximum position size in USD (18 decimals)
        uint256 maxPositionSize;
        /// @dev Maximum daily loss in USD (18 decimals)
        uint256 maxDailyLoss;
        /// @dev Maximum allowed leverage (1–50)
        uint256 maxLeverage;
        /// @dev Minimum seconds between executions
        uint256 cooldownSeconds;
        /// @dev Minimum confidence score required (0–100)
        uint256 minConfidence;
        bool isActive;
        uint256 lastExecuted;
        uint256 executionCount;
    }

    // -----------------------------------------------------------------------
    // State
    // -----------------------------------------------------------------------

    /// @dev Global strategy counter
    uint256 public nextStrategyId;

    /// @dev strategyId => Strategy
    mapping(uint256 => Strategy) public strategies;

    /// @dev user => array of owned strategy IDs
    mapping(address => uint256[]) public userStrategies;

    /// @dev Whitelisted execution agents
    mapping(address => bool) public isAgent;

    // -----------------------------------------------------------------------
    // Events
    // -----------------------------------------------------------------------

    event StrategyCreated(
        uint256 indexed strategyId,
        address indexed owner,
        string name,
        TriggerType triggerType,
        ActionType action
    );

    event StrategyUpdated(
        uint256 indexed strategyId,
        address indexed owner,
        TriggerType triggerType,
        ActionType action
    );

    event StrategyExecuted(
        uint256 indexed strategyId,
        address indexed agent,
        uint256 timestamp,
        uint256 executionCount,
        bytes result
    );

    event StrategyPaused(uint256 indexed strategyId, address indexed owner);
    event StrategyResumed(uint256 indexed strategyId, address indexed owner);

    event AgentAdded(address indexed agent);
    event AgentRemoved(address indexed agent);

    // -----------------------------------------------------------------------
    // Modifiers
    // -----------------------------------------------------------------------

    modifier onlyStrategyOwner(uint256 strategyId) {
        require(
            strategies[strategyId].owner == msg.sender,
            "StrategyRegistry: not owner"
        );
        _;
    }

    modifier onlyAgent() {
        require(isAgent[msg.sender], "StrategyRegistry: not agent");
        _;
    }

    modifier strategyExists(uint256 strategyId) {
        require(strategies[strategyId].id != 0, "StrategyRegistry: does not exist");
        _;
    }

    // -----------------------------------------------------------------------
    // Constructor
    // -----------------------------------------------------------------------

    constructor() Ownable(msg.sender) {}

    // -----------------------------------------------------------------------
    // Owner — agent management
    // -----------------------------------------------------------------------

    /**
     * @notice Whitelist an execution agent.
     */
    function addAgent(address agent) external onlyOwner {
        require(agent != address(0), "StrategyRegistry: zero address");
        require(!isAgent[agent], "StrategyRegistry: already agent");
        isAgent[agent] = true;
        emit AgentAdded(agent);
    }

    /**
     * @notice Remove an execution agent.
     */
    function removeAgent(address agent) external onlyOwner {
        require(isAgent[agent], "StrategyRegistry: not agent");
        isAgent[agent] = false;
        emit AgentRemoved(agent);
    }

    // -----------------------------------------------------------------------
    // Strategy lifecycle
    // -----------------------------------------------------------------------

    /**
     * @notice Create a new trading strategy.
     * @param name            Human-readable name
     * @param triggerType     Condition that triggers the strategy
     * @param triggerValue    Threshold value for the trigger
     * @param action          Action to take when triggered
     * @param actionParams    ABI-encoded parameters for the action
     * @param maxPositionSize Maximum position size in USD (18 dec)
     * @param maxDailyLoss    Maximum daily loss limit in USD (18 dec)
     * @param maxLeverage     Maximum leverage (1–50)
     * @param cooldownSeconds Minimum seconds between executions
     * @param minConfidence   Minimum confidence score (0–100)
     * @return strategyId     The newly created strategy's ID
     */
    function createStrategy(
        string calldata name,
        TriggerType triggerType,
        int256 triggerValue,
        ActionType action,
        bytes calldata actionParams,
        uint256 maxPositionSize,
        uint256 maxDailyLoss,
        uint256 maxLeverage,
        uint256 cooldownSeconds,
        uint256 minConfidence
    ) external returns (uint256 strategyId) {
        require(bytes(name).length > 0, "StrategyRegistry: empty name");
        require(bytes(name).length <= 64, "StrategyRegistry: name too long");
        require(maxLeverage >= 1 && maxLeverage <= 50, "StrategyRegistry: invalid leverage");
        require(minConfidence <= 100, "StrategyRegistry: invalid confidence");

        strategyId = ++nextStrategyId;

        strategies[strategyId] = Strategy({
            id: strategyId,
            owner: msg.sender,
            name: name,
            triggerType: triggerType,
            triggerValue: triggerValue,
            action: action,
            actionParams: actionParams,
            maxPositionSize: maxPositionSize,
            maxDailyLoss: maxDailyLoss,
            maxLeverage: maxLeverage,
            cooldownSeconds: cooldownSeconds,
            minConfidence: minConfidence,
            isActive: true,
            lastExecuted: 0,
            executionCount: 0
        });

        userStrategies[msg.sender].push(strategyId);

        emit StrategyCreated(strategyId, msg.sender, name, triggerType, action);
    }

    /**
     * @notice Update an existing strategy (owner only).
     *         The strategy must be paused before updating to prevent
     *         race conditions with agents.
     */
    function updateStrategy(
        uint256 strategyId,
        TriggerType triggerType,
        int256 triggerValue,
        ActionType action,
        bytes calldata actionParams,
        uint256 maxPositionSize,
        uint256 maxDailyLoss,
        uint256 maxLeverage,
        uint256 cooldownSeconds,
        uint256 minConfidence
    ) external onlyStrategyOwner(strategyId) strategyExists(strategyId) {
        require(!strategies[strategyId].isActive, "StrategyRegistry: pause first");
        require(maxLeverage >= 1 && maxLeverage <= 50, "StrategyRegistry: invalid leverage");
        require(minConfidence <= 100, "StrategyRegistry: invalid confidence");

        Strategy storage strat = strategies[strategyId];
        strat.triggerType = triggerType;
        strat.triggerValue = triggerValue;
        strat.action = action;
        strat.actionParams = actionParams;
        strat.maxPositionSize = maxPositionSize;
        strat.maxDailyLoss = maxDailyLoss;
        strat.maxLeverage = maxLeverage;
        strat.cooldownSeconds = cooldownSeconds;
        strat.minConfidence = minConfidence;

        emit StrategyUpdated(strategyId, msg.sender, triggerType, action);
    }

    /**
     * @notice Pause a strategy (owner only).
     */
    function pauseStrategy(uint256 strategyId)
        external
        onlyStrategyOwner(strategyId)
        strategyExists(strategyId)
    {
        require(strategies[strategyId].isActive, "StrategyRegistry: already paused");
        strategies[strategyId].isActive = false;
        emit StrategyPaused(strategyId, msg.sender);
    }

    /**
     * @notice Resume a paused strategy (owner only).
     */
    function resumeStrategy(uint256 strategyId)
        external
        onlyStrategyOwner(strategyId)
        strategyExists(strategyId)
    {
        require(!strategies[strategyId].isActive, "StrategyRegistry: already active");
        strategies[strategyId].isActive = true;
        emit StrategyResumed(strategyId, msg.sender);
    }

    /**
     * @notice Execute a strategy. Only callable by whitelisted agents.
     * @param strategyId   ID of the strategy to execute
     * @param confidence   Agent-provided confidence score (0–100)
     * @param executionData Additional off-chain data for the execution
     * @return result      ABI-encoded execution result
     */
    function executeStrategy(
        uint256 strategyId,
        uint256 confidence,
        bytes calldata executionData
    )
        external
        nonReentrant
        onlyAgent
        strategyExists(strategyId)
        returns (bytes memory result)
    {
        Strategy storage strat = strategies[strategyId];
        require(strat.isActive, "StrategyRegistry: strategy paused");
        require(confidence >= strat.minConfidence, "StrategyRegistry: low confidence");
        require(
            block.timestamp >= strat.lastExecuted + strat.cooldownSeconds,
            "StrategyRegistry: cooldown active"
        );

        strat.lastExecuted = block.timestamp;
        strat.executionCount += 1;

        // Encode result: (strategyId, action, actionParams, executionData, timestamp)
        result = abi.encode(
            strat.id,
            strat.action,
            strat.actionParams,
            executionData,
            block.timestamp
        );

        emit StrategyExecuted(
            strategyId,
            msg.sender,
            block.timestamp,
            strat.executionCount,
            result
        );
    }

    // -----------------------------------------------------------------------
    // View functions
    // -----------------------------------------------------------------------

    /**
     * @notice Get all strategy IDs owned by a user.
     */
    function getUserStrategies(address user) external view returns (uint256[] memory) {
        return userStrategies[user];
    }

    /**
     * @notice Get a strategy by ID.
     */
    function getStrategy(uint256 strategyId) external view returns (Strategy memory) {
        require(strategies[strategyId].id != 0, "StrategyRegistry: does not exist");
        return strategies[strategyId];
    }

    /**
     * @notice Returns true if a strategy is ready to execute (active + cooldown elapsed).
     */
    function canExecute(uint256 strategyId) external view returns (bool) {
        if (strategies[strategyId].id == 0) return false;
        Strategy storage strat = strategies[strategyId];
        return strat.isActive
            && block.timestamp >= strat.lastExecuted + strat.cooldownSeconds;
    }

    /**
     * @notice Get the number of strategies owned by a user.
     */
    function getUserStrategyCount(address user) external view returns (uint256) {
        return userStrategies[user].length;
    }
}
