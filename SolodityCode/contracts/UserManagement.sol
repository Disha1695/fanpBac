// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IFactoryPlayers {
    function isPlayer(address token) external view returns (bool);
    function pickX() external view returns (address);
    function isLeaderboard(address lb) external view returns (bool);
}

contract UserManagement is Initializable, OwnableUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20 for IERC20;

    IERC20 public usdt;
    address public factory;
    address public defaultReferrer;

    struct User {
        uint256 userId;
        address account;
        uint256 startTime;
        address referrer;
        uint256 directTeam;
        uint256 referralReward;
        uint256 totalReward;
        uint256 claimableReward;
        uint256 fanPoints;
    }

    struct Trade {
        address token;
        uint8 action; // 1 = buywithPICK, 2 = buywithFanPoints, 3 = buyPacks, 4 = openPack, 5 = sellTokens
        uint256 amount;
        uint256 time;
    }

    enum PackStatus { None, Sealed, Opened }

    struct Pack {
        uint256 packId;
        address owner;
        uint256 buyTime;
        uint256 openableAt;
        uint256 openTime;
        PackStatus status;
        address[] tokens;
    }

    struct LeaderboardReward {
        address leaderboard;
        uint256 amount;
        uint256 time;
    }

    struct FundFlow {
        uint8 kind;     // 1 = deposit (USDT -> PICKX), 2 = redeem (PICKX -> USDT)
        uint256 amount;
        uint256 time;
    }

    uint256 public totalUsers;

    mapping(address => User) public users;
    mapping(uint256 => address) public id;
    mapping(address => Trade[]) private trades;
    mapping(address => uint256[]) public directTeam;
    mapping(uint256 => Pack) private packById;       // global packId -> pack
    mapping(address => uint256[]) private userPacks;  // packIds owned by a user
    uint256 public packLock;
    mapping(address => LeaderboardReward[]) private leaderboardRewards;
    mapping(address => FundFlow[]) private fundFlows;

    event UserRegistered(uint256 indexed userId, address indexed account, address indexed referrer);
    event ReferralRewardAdded(address indexed UserAccount, address indexed referrer, uint256 amount);
    event ReferralClaimed(address indexed UserAccount, uint256 amount);
    event LeaderboardRewarded(address indexed user, address indexed leaderboard, uint256 amount);
    event DepositRecorded(address indexed user, uint256 amount, uint256 time);
    event RedeemRecorded(address indexed user, uint256 amount, uint256 time);

    function initialize(address owner_, address factory_, address usdt_, address defaultReferrer_) external initializer {
        __Ownable_init(owner_);
        __ReentrancyGuard_init();

        factory = factory_;
        usdt = IERC20(usdt_);
        defaultReferrer = defaultReferrer_;
        packLock = 2 days;
    }

    function setPackLock(uint256 _packLock) external onlyOwner {
        packLock = _packLock;
    }

    modifier onlyPlayer() {
        require(IFactoryPlayers(factory).isPlayer(msg.sender), "Only player");
        _;
    }

    modifier onlyFactory() {
        require(msg.sender == factory, "Only factory");
        _;
    }

    function register(uint256 uid, address referrer) external {
        require(users[msg.sender].userId == 0 && id[uid] == address(0), "Already registered");
        address finalReferrer = referrer;
        if (finalReferrer == address(0) || finalReferrer == msg.sender || users[finalReferrer].userId == 0) {
            finalReferrer = defaultReferrer;
        }
        User storage u = users[msg.sender];
        u.userId = uid;
        u.account = msg.sender;
        u.startTime = block.timestamp;
        u.referrer = finalReferrer;
        id[uid] = msg.sender;
        users[finalReferrer].directTeam += 1;
        directTeam[finalReferrer].push(uid);
        totalUsers++;

        emit UserRegistered(uid, msg.sender, finalReferrer);
    }

    function addTrade(address user, address token, uint8 action, uint256 amount) external {
        require(msg.sender == factory || IFactoryPlayers(factory).isPlayer(msg.sender), "Not authorized");
        trades[user].push(Trade(token, action, amount, block.timestamp));
    }

    function buyPacks(address user, uint256[] calldata _packIds) external onlyFactory {
        require(_packIds.length > 0, "Empty packIds");
        for (uint256 i = 0; i < _packIds.length; i++) {
            uint256 pid = _packIds[i];
            require(packById[pid].status == PackStatus.None, "Pack taken");
            Pack storage p = packById[pid];
            p.packId = pid;
            p.owner = user;
            p.buyTime = block.timestamp;
            p.openableAt = block.timestamp + packLock;
            p.status = PackStatus.Sealed;
            userPacks[user].push(pid);
        }
    }

    function openPack(address user, uint256 packId, address[] calldata players) external onlyFactory {
        Pack storage p = packById[packId];
        require(p.owner == user, "Not your pack");
        require(p.status == PackStatus.Sealed, "Not sealed");
        require(block.timestamp >= p.openableAt, "Still locked");
        p.status = PackStatus.Opened;
        p.openTime = block.timestamp;
        for (uint256 i = 0; i < players.length; i++) {
            p.tokens.push(players[i]);
        }
    }

    function getPack(uint256 packId) external view returns (Pack memory) {
        return packById[packId];
    }

    function getUserPacks(address user, uint256 offset, uint256 limit) external view returns (Pack[] memory) {
        uint256[] storage ids = userPacks[user];
        uint256 end = offset + limit;
        if (end > ids.length) end = ids.length;
        if (offset >= end) return new Pack[](0);
        Pack[] memory out = new Pack[](end - offset);
        for (uint256 i = 0; i < out.length; i++) {
            out[i] = packById[ids[offset + i]];
        }
        return out;
    }

    function addReferralReward(address trader, uint256 amount) external onlyPlayer {
        address ref = users[trader].referrer;
        if (ref == address(0)) return;
        users[ref].referralReward += amount;
        users[ref].totalReward += amount;
        IERC20(IFactoryPlayers(factory).pickX()).safeTransfer(ref, amount);
        emit ReferralRewardAdded(trader, ref, amount);
    }

    function recordLeaderboardReward(address user, uint256 amount) external {
        require(IFactoryPlayers(factory).isLeaderboard(msg.sender), "Not leaderboard");
        require(user != address(0), "Zero user");
        users[user].fanPoints += amount;
        leaderboardRewards[user].push(LeaderboardReward(msg.sender, amount, block.timestamp));
        emit LeaderboardRewarded(user, msg.sender, amount);
    }

    function recordDeposit(address user, uint256 amount) external {
        require(msg.sender == IFactoryPlayers(factory).pickX(), "Not pickx");
        require(user != address(0), "Zero user");
        fundFlows[user].push(FundFlow(1, amount, block.timestamp));
        emit DepositRecorded(user, amount, block.timestamp);
    }

    function recordRedeem(address user, uint256 amount) external onlyFactory {
        require(user != address(0), "Zero user");
        fundFlows[user].push(FundFlow(2, amount, block.timestamp));
        emit RedeemRecorded(user, amount, block.timestamp);
    }

    function getFundFlows(address user, uint256 offset, uint256 limit) external view returns (FundFlow[] memory) {
        FundFlow[] storage arr = fundFlows[user];
        uint256 end = offset + limit;
        if (end > arr.length) end = arr.length;
        if (offset >= end) return new FundFlow[](0);
        FundFlow[] memory out = new FundFlow[](end - offset);
        for (uint256 i = 0; i < out.length; i++) {
            out[i] = arr[offset + i];
        }
        return out;
    }

    function getLeaderboardRewards(address user, uint256 offset, uint256 limit) external view returns (LeaderboardReward[] memory) {
        LeaderboardReward[] storage arr = leaderboardRewards[user];
        uint256 end = offset + limit;
        if (end > arr.length) end = arr.length;
        if (offset >= end) return new LeaderboardReward[](0);
        LeaderboardReward[] memory out = new LeaderboardReward[](end - offset);
        for (uint256 i = 0; i < out.length; i++) {
            out[i] = arr[offset + i];
        }
        return out;
    }

    function getTeams(address user, uint256 offset, uint256 limit) external view returns (User[] memory) {
        uint256[] storage arr = directTeam[user];
        uint256 end = offset + limit;
        if (end > arr.length) end = arr.length;
        if (offset >= end) return new User[](0);
        uint256 size = end - offset;
        User[] memory out = new User[](size);
        for (uint256 i = 0; i < size; i++) {
            uint256 uid = arr[offset + i];
            address userAddr = id[uid];
            out[i] = users[userAddr];
        }
        return out;
    }

    function getTrades(address user, uint256 offset, uint256 limit) external view returns (Trade[] memory) {
        Trade[] storage arr = trades[user];
        uint256 end = offset + limit;
        if (end > arr.length) end = arr.length;
        if (offset >= end) return new Trade[](0);

        Trade[] memory out = new Trade[](end - offset);
        for (uint256 i = 0; i < out.length; i++) {
            out[i] = arr[offset + i];
        }
        return out;
    }

    function getUsers(uint256 offset, uint256 limit) external view returns (User[] memory) {
        if (limit == 0) return new User[](0);
        uint256 start = offset + 1;
        uint256 end = start + limit - 1;
        if (start > totalUsers) return new User[](0);
        if (end > totalUsers) end = totalUsers;
        uint256 size = end - start + 1;
        User[] memory result = new User[](size);
        uint256 idx = 0;
        for (uint256 uid = start; uid <= end; uid++) {
            address userAddr = id[uid];
            result[idx] = users[userAddr];
            idx++;
        }
        return result;
    }

    function updateFactory(address _factory) external onlyOwner {
        factory = _factory;
    }
}