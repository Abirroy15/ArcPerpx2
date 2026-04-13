// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title PointsSystem
 * @notice Trading points, badges, leaderboard, and season epochs for ArcPerpX.
 *         Badges are non-transferable ERC-1155 tokens.
 *
 * Points formula:
 *   base = volumeUSD / 10 (1 point per $10 volume, 18-decimal USD)
 *   multipliers applied:
 *     - Early user (first 1000 registered): 2x
 *     - High volume (lifetime > $100k): 1.5x (scaled as 3/2)
 *     - Referral (has a referrer): 1.2x (scaled as 6/5)
 *     - News trade: additional 1.5x
 *
 * Badge IDs:
 *   0 = Bronze, 1 = Silver, 2 = Gold, 3 = Diamond,
 *   4 = NewsTrader, 5 = BestAlphaCaller
 */
contract PointsSystem is Ownable, ERC1155, ReentrancyGuard {
    // -----------------------------------------------------------------------
    // Constants
    // -----------------------------------------------------------------------

    uint256 public constant POINTS_PER_10_USD = 1e18;   // 1 point unit, 18 dec
    uint256 public constant USD_UNIT = 10e18;            // $10 in 18-dec USD
    uint256 public constant EARLY_USER_LIMIT = 1000;
    uint256 public constant HIGH_VOLUME_THRESHOLD = 100_000e18; // $100k in 18-dec USD

    // Badge IDs
    uint256 public constant BADGE_BRONZE = 0;
    uint256 public constant BADGE_SILVER = 1;
    uint256 public constant BADGE_GOLD = 2;
    uint256 public constant BADGE_DIAMOND = 3;
    uint256 public constant BADGE_NEWS_TRADER = 4;
    uint256 public constant BADGE_BEST_ALPHA_CALLER = 5;

    uint256 public constant LEADERBOARD_SIZE = 100;

    // -----------------------------------------------------------------------
    // State — user data
    // -----------------------------------------------------------------------

    /// @dev user => cumulative trading volume in USD (18 decimals)
    mapping(address => uint256) public userVolume;

    /// @dev user => total accumulated points (18 decimals)
    mapping(address => uint256) public userPoints;

    /// @dev user => season points (reset each season)
    mapping(address => uint256) public userSeasonPoints;

    /// @dev user => referrer
    mapping(address => address) public referrer;

    /// @dev user => whether they are an early user
    mapping(address => bool) public isEarlyUser;

    /// @dev user => whether they have been registered (first volume add)
    mapping(address => bool) public isRegistered;

    /// @dev Authorized callers that can add volume (PerpEngine, etc.)
    mapping(address => bool) public isVolumeReporter;

    /// @dev Count of registered users (for early user determination)
    uint256 public registeredUserCount;

    // -----------------------------------------------------------------------
    // Leaderboard
    // -----------------------------------------------------------------------

    /// @dev Sorted leaderboard of top-100 addresses by season points
    address[LEADERBOARD_SIZE] public leaderboard;
    uint256 public leaderboardSize;

    // -----------------------------------------------------------------------
    // Season
    // -----------------------------------------------------------------------

    uint256 public seasonId;
    uint256 public seasonEndTime;

    /// @dev seasonId => snapshot of top-100 (address => points)
    mapping(uint256 => address[LEADERBOARD_SIZE]) public seasonSnapshots;
    mapping(uint256 => uint256[LEADERBOARD_SIZE]) public seasonSnapshotPoints;

    // -----------------------------------------------------------------------
    // Badge minting guard
    // -----------------------------------------------------------------------

    /// @dev user => badgeId => whether they already have this badge
    mapping(address => mapping(uint256 => bool)) public hasBadge;

    // -----------------------------------------------------------------------
    // Events
    // -----------------------------------------------------------------------

    event PointsEarned(
        address indexed user,
        uint256 rawPoints,
        uint256 multipliedPoints,
        uint256 totalPoints,
        bool isNewsTrade
    );

    event BadgeMinted(address indexed user, uint256 indexed badgeId, uint256 seasonId);

    event SeasonEnded(
        uint256 indexed seasonId,
        address[LEADERBOARD_SIZE] topAddresses,
        uint256 snapshotTime
    );

    event ReferralRegistered(address indexed user, address indexed referrer);

    event VolumeReporterSet(address indexed reporter, bool enabled);

    event SeasonStarted(uint256 indexed seasonId, uint256 endTime);

    // -----------------------------------------------------------------------
    // Modifiers
    // -----------------------------------------------------------------------

    modifier onlyVolumeReporter() {
        require(isVolumeReporter[msg.sender] || msg.sender == owner(), "PointsSystem: not reporter");
        _;
    }

    // -----------------------------------------------------------------------
    // Constructor
    // -----------------------------------------------------------------------

    constructor() Ownable(msg.sender) ERC1155("https://arcperpx.io/api/badges/{id}.json") {
        seasonId = 1;
        seasonEndTime = block.timestamp + 7 days;
        emit SeasonStarted(seasonId, seasonEndTime);
    }

    // -----------------------------------------------------------------------
    // Owner functions
    // -----------------------------------------------------------------------

    function setVolumeReporter(address reporter, bool enabled) external onlyOwner {
        isVolumeReporter[reporter] = enabled;
        emit VolumeReporterSet(reporter, enabled);
    }

    function setURI(string calldata newUri) external onlyOwner {
        _setURI(newUri);
    }

    // -----------------------------------------------------------------------
    // Core functions
    // -----------------------------------------------------------------------

    /**
     * @notice Register a referral relationship.
     * @param user     The user being referred
     * @param _referrer The user who referred them
     */
    function registerReferral(address user, address _referrer) external onlyVolumeReporter {
        require(user != address(0) && _referrer != address(0), "PointsSystem: zero addr");
        require(user != _referrer, "PointsSystem: self-referral");
        require(referrer[user] == address(0), "PointsSystem: already referred");
        referrer[user] = _referrer;
        emit ReferralRegistered(user, _referrer);
    }

    /**
     * @notice Add trading volume for a user and award points.
     * @param user       Trader address
     * @param volumeUSD  Volume in USD (18 decimals)
     * @param isNewsTrade Whether this trade was triggered by a news event
     */
    function addVolume(
        address user,
        uint256 volumeUSD,
        bool isNewsTrade
    ) external nonReentrant onlyVolumeReporter {
        require(user != address(0), "PointsSystem: zero user");
        require(volumeUSD > 0, "PointsSystem: zero volume");

        // Register user on first volume
        if (!isRegistered[user]) {
            isRegistered[user] = true;
            registeredUserCount++;
            if (registeredUserCount <= EARLY_USER_LIMIT) {
                isEarlyUser[user] = true;
            }
        }

        userVolume[user] += volumeUSD;

        // Base points: 1 point per $10
        uint256 rawPoints = (volumeUSD * POINTS_PER_10_USD) / USD_UNIT;
        if (rawPoints == 0) return;

        // Apply multipliers using scaled integer arithmetic
        // Start with 1000x base (denominator = 1000) to avoid fractions
        uint256 numerator = 1000;
        uint256 denominator = 1000;

        // Early user: 2x
        if (isEarlyUser[user]) {
            numerator *= 2;
        }

        // High volume: 1.5x (3/2)
        if (userVolume[user] >= HIGH_VOLUME_THRESHOLD) {
            numerator *= 3;
            denominator *= 2;
        }

        // Referral: 1.2x (6/5)
        if (referrer[user] != address(0)) {
            numerator *= 6;
            denominator *= 5;
        }

        // News trade: additional 1.5x (3/2)
        if (isNewsTrade) {
            numerator *= 3;
            denominator *= 2;
        }

        uint256 multipliedPoints = (rawPoints * numerator) / denominator;

        userPoints[user] += multipliedPoints;
        userSeasonPoints[user] += multipliedPoints;

        // Award referrer 10% of the multiplied points
        address ref = referrer[user];
        if (ref != address(0)) {
            uint256 referrerBonus = multipliedPoints / 10;
            userPoints[ref] += referrerBonus;
            userSeasonPoints[ref] += referrerBonus;
            emit PointsEarned(ref, 0, referrerBonus, userPoints[ref], false);
        }

        _updateLeaderboard(user);

        emit PointsEarned(user, rawPoints, multipliedPoints, userPoints[user], isNewsTrade);

        // Auto-check season end
        if (block.timestamp >= seasonEndTime) {
            _endSeason();
        }
    }

    /**
     * @notice End the current season, snapshot the leaderboard, start a new season.
     *         Can be called by owner or automatically triggered in addVolume.
     */
    function endSeason() external onlyOwner {
        require(block.timestamp >= seasonEndTime, "PointsSystem: season ongoing");
        _endSeason();
    }

    /**
     * @notice Mint a badge to a user. Each badge can only be minted once per user.
     * @param user    Recipient address
     * @param badgeId Badge identifier (0–5)
     */
    function mintBadge(address user, uint256 badgeId) external onlyOwner {
        require(user != address(0), "PointsSystem: zero user");
        require(badgeId <= BADGE_BEST_ALPHA_CALLER, "PointsSystem: invalid badge");
        require(!hasBadge[user][badgeId], "PointsSystem: badge already minted");

        hasBadge[user][badgeId] = true;
        _mint(user, badgeId, 1, "");
        emit BadgeMinted(user, badgeId, seasonId);
    }

    /**
     * @notice Get the current top-100 leaderboard (addresses, sorted by season points descending).
     */
    function getLeaderboard()
        external
        view
        returns (address[] memory addrs, uint256[] memory points)
    {
        uint256 size = leaderboardSize;
        addrs = new address[](size);
        points = new uint256[](size);
        for (uint256 i = 0; i < size; i++) {
            addrs[i] = leaderboard[i];
            points[i] = userSeasonPoints[leaderboard[i]];
        }
    }

    /**
     * @notice Get snapshot of a past season's top-100.
     */
    function getSeasonSnapshot(uint256 _seasonId)
        external
        view
        returns (address[LEADERBOARD_SIZE] memory addrs, uint256[LEADERBOARD_SIZE] memory pts)
    {
        return (seasonSnapshots[_seasonId], seasonSnapshotPoints[_seasonId]);
    }

    // -----------------------------------------------------------------------
    // Internal functions
    // -----------------------------------------------------------------------

    function _endSeason() internal {
        uint256 currentSeason = seasonId;

        // Snapshot leaderboard
        for (uint256 i = 0; i < leaderboardSize; i++) {
            seasonSnapshots[currentSeason][i] = leaderboard[i];
            seasonSnapshotPoints[currentSeason][i] = userSeasonPoints[leaderboard[i]];
        }

        emit SeasonEnded(currentSeason, seasonSnapshots[currentSeason], block.timestamp);

        // Reset season points and leaderboard
        for (uint256 i = 0; i < leaderboardSize; i++) {
            address addr = leaderboard[i];
            userSeasonPoints[addr] = 0;
            leaderboard[i] = address(0);
        }
        leaderboardSize = 0;

        // Start new season
        seasonId = currentSeason + 1;
        seasonEndTime = block.timestamp + 7 days;
        emit SeasonStarted(seasonId, seasonEndTime);
    }

    /**
     * @dev Maintain a sorted leaderboard of top-100 users by season points.
     *      Uses insertion sort on update — O(n) worst case for n=100.
     */
    function _updateLeaderboard(address user) internal {
        uint256 userPts = userSeasonPoints[user];
        uint256 size = leaderboardSize;

        // Find if user is already in leaderboard
        int256 existingIdx = -1;
        for (uint256 i = 0; i < size; i++) {
            if (leaderboard[i] == user) {
                existingIdx = int256(i);
                break;
            }
        }

        if (existingIdx >= 0) {
            // User already on leaderboard — re-sort upward from their position
            uint256 idx = uint256(existingIdx);
            while (idx > 0 && userSeasonPoints[leaderboard[idx - 1]] < userSeasonPoints[leaderboard[idx]]) {
                address tmp = leaderboard[idx - 1];
                leaderboard[idx - 1] = leaderboard[idx];
                leaderboard[idx] = tmp;
                idx--;
            }
            return;
        }

        // User not on leaderboard
        if (size < LEADERBOARD_SIZE) {
            // There's room: append and sort up
            leaderboard[size] = user;
            leaderboardSize = size + 1;
            uint256 idx = size;
            while (idx > 0 && userSeasonPoints[leaderboard[idx - 1]] < userPts) {
                address tmp = leaderboard[idx - 1];
                leaderboard[idx - 1] = leaderboard[idx];
                leaderboard[idx] = tmp;
                idx--;
            }
        } else {
            // Leaderboard is full — check if user beats the last entry
            address lastAddr = leaderboard[LEADERBOARD_SIZE - 1];
            if (userPts > userSeasonPoints[lastAddr]) {
                leaderboard[LEADERBOARD_SIZE - 1] = user;
                // Sort up from end
                uint256 idx = LEADERBOARD_SIZE - 1;
                while (idx > 0 && userSeasonPoints[leaderboard[idx - 1]] < userPts) {
                    address tmp = leaderboard[idx - 1];
                    leaderboard[idx - 1] = leaderboard[idx];
                    leaderboard[idx] = tmp;
                    idx--;
                }
            }
        }
    }

    // -----------------------------------------------------------------------
    // Non-transferable enforcement (soulbound badges)
    // -----------------------------------------------------------------------

    /**
     * @dev Override transfer functions to make badges non-transferable (soulbound).
     *      Minting (from == address(0)) is always allowed.
     */
    function safeTransferFrom(
        address from,
        address to,
        uint256 id,
        uint256 amount,
        bytes memory data
    ) public override {
        require(from == address(0), "PointsSystem: badges are non-transferable");
        super.safeTransferFrom(from, to, id, amount, data);
    }

    function safeBatchTransferFrom(
        address from,
        address to,
        uint256[] memory ids,
        uint256[] memory amounts,
        bytes memory data
    ) public override {
        require(from == address(0), "PointsSystem: badges are non-transferable");
        super.safeBatchTransferFrom(from, to, ids, amounts, data);
    }
}
