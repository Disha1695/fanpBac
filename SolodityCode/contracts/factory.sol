// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/proxy/Clones.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IPlayerToken {
    function initialize(
        
        string memory name_,
        uint256 playerId_,
        string memory symbol_,
        address factory_,
        address usdt_,
        address userManagement_,
        uint256 basePrice_,
        uint256 maxMultiplier_,
        uint256 referenceShares_,
        uint256 ipoStart_,
        uint256 ipoEnd_,
        uint256 ipoCap_,
        uint8 role_
    ) external;

    function pause(bool p) external;
    function updateRate(uint256 _rate, uint256 _window) external;
    function setTransferAllowed(address account, bool allowed) external;
    function factoryAllocation() external view returns (uint256);
}

interface ILiquidityPool {
    function createPool(address token, uint256 tokenAmount, uint256 pickxAmount) external;
}

interface ILeaderboard {
    function initialize(address factory_, address usdt_, uint256 startTime_, uint256 endTime_, uint256 prizePool_) external;
    function updateTime(uint256 _startTime, uint256 _endTime) external;
    function setPrizePool(uint256 _prizePool) external;
    function distributeLeaderboard(address[] calldata users, uint256[] calldata amounts) external;
}

interface IPickX {
    function redeem(uint256 amount, address to) external;
    function mint(address to, uint256 amount) external;
    function setMinter(address account, bool allowed) external;
}

interface IFanPoints {
    function mint(address to, uint256 amount) external;
    function setTransferAllowed(address account, bool allowed) external;
    function setBurner(address account, bool allowed) external;
}

interface IUserManagementView {
    function users(address user) external view returns (
        uint256 userId,
        address account,
        uint256 startTime,
        address referrer,
        uint256 directTeam,
        uint256 referralReward,
        uint256 totalReward,
        uint256 claimableReward
    );
    function addTrade(address user, address token, uint8 action, uint256 amount) external;
    function buyPacks(address user, uint256[] calldata _packIds) external;
    function openPack(address user, uint256 packId, address[] calldata players) external;
    function recordRedeem(address user, uint256 amount) external;
}

contract Factory is Initializable, OwnableUpgradeable {
    using Clones for address;
    using SafeERC20 for IERC20;

    IERC20 public usdt;
    address public playerTokenImpl;
    address public leaderboardImpl;
    address public userManagement;
    address public pickX;
    address public liquidityPool;
    address public fanPoints;

    uint256 public buyFeeBps;
    uint256 public sellFeeBps;
    uint256 public referralFeeBps;

    address[] public allPlayers;
    mapping(address => bool) public isPlayer;
    mapping(address => bool) public pausedPlayer;

    address[] public allLeaderboards;
    mapping(address => bool) public isLeaderboard;
    uint256 public platformTreasury;

    uint256 public constant PACK_PRICE = 25e18;
    uint256 public constant PLAYERS_PER_PACK = 4;
    uint256 public constant TOKENS_PER_PLAYER = 125e18; // 500 player tokens per pack
    mapping(address => uint256) public packDistributed;  // player token -> tokens handed out via packs

    event FeesUpdated(uint256 buyFee, uint256 sellFee, uint256 referralFee);
    event RateUpdated(uint256 rate, uint256 window, uint256 timestamp);
    event PlayerCreated(address token,uint256 playerId,string name,string symbol,uint256 basePrice,uint256 maxMultiplier,uint256 referenceShares,uint256 ipoStart,uint256 ipoEnd,uint256 ipoCap);
    event LeaderboardCreated(address leaderboard,uint256 startTime,uint256 endTime,uint256 prizePool);
    event LeaderboardRootUpdated(address leaderboard, bytes32 root, uint256 timestamp);
    event PlayerPaused(address token, bool paused, uint256 timestamp);
    event PlayerTokenImplUpdated(address playerTokenImpl, uint256 timestamp);
    event LeaderboardImplUpdated(address leaderboardImpl, uint256 timestamp);
    event LeaderboardUpdated(address leaderboard, uint256 startTime, uint256 endTime, uint256 timestamp);
    event LeaderboardPrizePoolUpdated(address leaderboard, uint256 prizePool, uint256 timestamp);
    event PickXUpdated(address pickX, uint256 timestamp);
    event FanPointsUpdated(address fanPoints, uint256 timestamp);
    event Swapped(address indexed user, uint256 amount, uint256 timestamp);
    event LiquidityPoolUpdated(address liquidityPool, uint256 timestamp);
    event LeaderboardDistributed(address indexed leaderboard, uint256 count, uint256 timestamp);
    event packsBought(address indexed user, uint256[] packIds, uint256 amount, uint256 timestamp);
    event packOpened(address indexed user, uint256 packId, address[] players, uint256 timestamp);



    function initialize(address owner_,address usdt_,address playerTokenImpl_,address leaderboardImpl_,address userManagement_) external initializer {
        __Ownable_init(owner_);
        usdt = IERC20(usdt_);
        playerTokenImpl = playerTokenImpl_;
        leaderboardImpl = leaderboardImpl_;
        userManagement = userManagement_;

        buyFeeBps = 250;
        sellFeeBps = 500;
        referralFeeBps = 250;
    }

    function setFees(uint256 _buy, uint256 _sell,  uint256 _referral) external onlyOwner {
        buyFeeBps = _buy;
        sellFeeBps = _sell;
        referralFeeBps = _referral;
        emit FeesUpdated(_buy, _sell, _referral);
    }

    function updateRate(uint256 _rate, uint256 _window) external onlyOwner {
        IPlayerToken(playerTokenImpl).updateRate(_rate, _window);
        emit RateUpdated(_rate, _window, block.timestamp);
    }

    function createPlayers(string[] calldata names_,uint256[] calldata playerIds_,string[] calldata symbols_,uint256[] calldata basePrices_,uint256[] calldata maxMultipliers_,uint256[] calldata referenceShares_,uint256[] calldata ipoStarts_,uint256[] calldata ipoEnds_,uint256[] calldata ipoCaps_,uint8[] calldata roles_) external onlyOwner {
        uint256 len = playerIds_.length;
        require(
            len == names_.length && len == symbols_.length && len == basePrices_.length && len == maxMultipliers_.length &&
            len == referenceShares_.length && len == ipoStarts_.length && len == ipoEnds_.length && len == ipoCaps_.length &&
            len == roles_.length,
            "Length mismatch"
        );
        require(liquidityPool != address(0), "LP not set");
        require(pickX != address(0), "PickX not set");
        require(fanPoints != address(0), "FanPoints not set");

        for (uint256 i = 0; i < len; i++) {
            address token = playerTokenImpl.clone();
            IPlayerToken(token).initialize(
                names_[i],
                playerIds_[i],
                symbols_[i],
                address(this),
                address(usdt),
                userManagement,
                basePrices_[i],
                maxMultipliers_[i],
                referenceShares_[i],
                ipoStarts_[i],
                ipoEnds_[i],
                ipoCaps_[i],
                roles_[i]
            );
            allPlayers.push(token);
            isPlayer[token] = true;

            _seedPool(token, basePrices_[i]);

            emit PlayerCreated(token,playerIds_[i],names_[i],symbols_[i],basePrices_[i],maxMultipliers_[i],referenceShares_[i],ipoStarts_[i],ipoEnds_[i],ipoCaps_[i]);
        }
    }

    function _seedPool(address token, uint256 basePrice) internal {
        uint256 tokenSeed = IERC20(token).balanceOf(address(this)) - IPlayerToken(token).factoryAllocation();
        uint256 pickxSeed = (tokenSeed * basePrice) / 1e18;
        require(tokenSeed > 0 && pickxSeed > 0, "Bad seed");

        IPlayerToken(token).setTransferAllowed(liquidityPool, true);
        IPlayerToken(token).setTransferAllowed(address(this), true);
        IFanPoints(fanPoints).setBurner(token, true);
        IPickX(pickX).mint(address(this), pickxSeed);

        IERC20(token).forceApprove(liquidityPool, tokenSeed);
        IERC20(pickX).forceApprove(liquidityPool, pickxSeed);
        ILiquidityPool(liquidityPool).createPool(token, tokenSeed, pickxSeed);
    }

    function createLeaderboards(uint256[] calldata startTimes,uint256[] calldata endTimes,uint256[] calldata prizePool) external onlyOwner {
        require(startTimes.length == endTimes.length && startTimes.length == prizePool.length, "Length mismatch");
        require(fanPoints != address(0), "FanPoints not set");
        for (uint256 i = 0; i < startTimes.length; i++) {
            address lb = leaderboardImpl.clone();
            ILeaderboard(lb).initialize(address(this), address(usdt), startTimes[i], endTimes[i], prizePool[i]);
            allLeaderboards.push(lb);
            isLeaderboard[lb] = true;

            IFanPoints(fanPoints).mint(lb, prizePool[i]);
            IFanPoints(fanPoints).setTransferAllowed(lb, true);

            emit LeaderboardCreated(lb,startTimes[i],endTimes[i],prizePool[i]);
        }
    }

    function distributeLeaderboard(address leaderboard, address[] calldata users, uint256[] calldata amounts) external onlyOwner {
        require(isLeaderboard[leaderboard], "Not leaderboard");
        ILeaderboard(leaderboard).distributeLeaderboard(users, amounts);
        emit LeaderboardDistributed(leaderboard, users.length, block.timestamp);
    }

    function pausePlayer(address token, bool p) external onlyOwner {
        require(isPlayer[token], "Not player");
        pausedPlayer[token] = p;
        IPlayerToken(token).pause(p);
        emit PlayerPaused(token, p, block.timestamp);
    }

    function notifyFees(uint256 toPlatform) external {
        require(isPlayer[msg.sender], "Only player");
        platformTreasury += toPlatform;
    }

    function withdrawPlatform(address to, uint256 amount) external onlyOwner {
        require(amount <= platformTreasury, "Exceeds");
        platformTreasury -= amount;
        usdt.safeTransfer(to, amount);
    }   

    function setPlayerTokenImpl(address _playerTokenImpl) external onlyOwner {
        playerTokenImpl = _playerTokenImpl;
        emit PlayerTokenImplUpdated(_playerTokenImpl, block.timestamp);
    }

    function setLeaderboardImpl(address _leaderboardImpl) external onlyOwner {
        leaderboardImpl = _leaderboardImpl;
        emit LeaderboardImplUpdated(_leaderboardImpl, block.timestamp);
    }

    function updateLeaderBoard(address leaderboard, uint256 startTime, uint256 endTime) external onlyOwner {
        ILeaderboard(leaderboard).updateTime(startTime, endTime);
        emit LeaderboardUpdated(leaderboard, startTime, endTime, block.timestamp);
    }

    function setPrizePool(address leaderboard, uint256 prizePool) external onlyOwner {
        ILeaderboard(leaderboard).setPrizePool(prizePool);
        emit LeaderboardPrizePoolUpdated(leaderboard, prizePool, block.timestamp);
    }

    function setPickX(address _pickX) external onlyOwner {
        pickX = _pickX;
        // If the pool is already set, authorize it to mint PICKX (fanpoints conversion).
        if (liquidityPool != address(0)) {
            IPickX(_pickX).setMinter(liquidityPool, true);
        }
        emit PickXUpdated(_pickX, block.timestamp);
    }

    function setFanPoints(address _fanPoints) external onlyOwner {
        fanPoints = _fanPoints;
        emit FanPointsUpdated(_fanPoints, block.timestamp);
    }

    function setUsdt(address _usdt) external onlyOwner {
        require(_usdt != address(0), "Zero usdt");
        usdt = IERC20(_usdt);
    }

    function setLiquidityPool(address _liquidityPool) external onlyOwner {
        liquidityPool = _liquidityPool;
        isPlayer[_liquidityPool] = true;
        if (pickX != address(0)) {
            IPickX(pickX).setMinter(_liquidityPool, true);
        }
        emit LiquidityPoolUpdated(_liquidityPool, block.timestamp);
    }

    function setPlayerTransferAllowed(address token, address account, bool allowed) external onlyOwner {
        require(isPlayer[token], "Not player");
        IPlayerToken(token).setTransferAllowed(account, allowed);
    }

    function swap(uint256 amount) external {
        require(pickX != address(0), "PickX not set");
        require(amount > 0, "Zero amount");
        (uint256 userId,,,,,,,) = IUserManagementView(userManagement).users(msg.sender);
        require(userId != 0, "Not registered");

        IERC20(pickX).safeTransferFrom(msg.sender, address(this), amount);
        IERC20(pickX).safeTransfer(pickX, amount);
        IERC20(usdt).safeTransfer(pickX, amount);
        IPickX(pickX).redeem(amount, msg.sender);
        IUserManagementView(userManagement).recordRedeem(msg.sender, amount);

        emit Swapped(msg.sender, amount, block.timestamp);
    }

    function buyPacks(uint256[] calldata _packIds) external {
        uint256 n = _packIds.length;
        require(n >= 3 && n <= 100, "3..100 packs");
        (uint256 userId,,,,,,,) = IUserManagementView(userManagement).users(msg.sender);
        require(userId != 0, "Not registered");

        uint256 amount = n * PACK_PRICE;
        IERC20(pickX).safeTransferFrom(msg.sender, address(this), amount);
        IUserManagementView(userManagement).addTrade(msg.sender, address(0), 3, amount);
        IUserManagementView(userManagement).buyPacks(msg.sender, _packIds);
        emit packsBought(msg.sender, _packIds, amount, block.timestamp);
    }

    function openPacks(
        address user,
        uint256[]   calldata _packIds,
        address[][] calldata _players
    ) external onlyOwner {
        uint256 n = _packIds.length;
        require(n > 0 && n == _players.length, "len");

        for (uint256 i = 0; i < n; i++) {
            address[] calldata tk = _players[i];
            require(tk.length == PLAYERS_PER_PACK, "Need 4 players");
            IUserManagementView(userManagement).openPack(user, _packIds[i], tk);

            for (uint256 j = 0; j < PLAYERS_PER_PACK; j++) {
                address player = tk[j];
                require(isPlayer[player], "Not a player token");
                packDistributed[player] += TOKENS_PER_PLAYER;
                require(
                    packDistributed[player] <= IPlayerToken(player).factoryAllocation(),
                    "Allocation exhausted"
                );
                IERC20(player).safeTransfer(user, TOKENS_PER_PLAYER);
                IUserManagementView(userManagement).addTrade(user, player, 4, TOKENS_PER_PLAYER);
            }
            emit packOpened(user, _packIds[i], tk, block.timestamp);
        }
    }
}