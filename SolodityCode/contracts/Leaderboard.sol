// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IFactoryConfig {
    function fanPoints() external view returns (address);
    function userManagement() external view returns (address);
}

interface IFanPointsDistribute {
    function distribute(address user, uint256 amount) external;
}

interface IUserManagementHistory {
    function recordLeaderboardReward(address user, uint256 amount) external;
}

contract Leaderboard is Initializable, OwnableUpgradeable, ReentrancyGuardUpgradeable { 
    using SafeERC20 for IERC20;

    IERC20 public usdt;
    address public factory;

    uint256 public startTime;
    uint256 public endTime;
    uint256 public prizePool; // FanPoints

    event Distributed(address indexed user, uint256 amount, uint256 timestamp);

    function initialize(address factory_, address usdt_, uint256 startTime_, uint256 endTime_, uint256 prizePool_) external initializer {
        __Ownable_init(factory_);
        __ReentrancyGuard_init();

        factory = factory_;
        usdt = IERC20(usdt_);
        startTime = startTime_;
        endTime = endTime_;
        prizePool = prizePool_;
    }

    function distributeLeaderboard(address[] calldata users, uint256[] calldata amounts) external onlyOwner nonReentrant {
        require(users.length == amounts.length, "Length mismatch");

        address fp = IFactoryConfig(factory).fanPoints();
        address um = IFactoryConfig(factory).userManagement();

        for (uint256 i = 0; i < users.length; i++) {
            IFanPointsDistribute(fp).distribute(users[i], amounts[i]);
            IUserManagementHistory(um).recordLeaderboardReward(users[i], amounts[i]);
            emit Distributed(users[i], amounts[i], block.timestamp);
        }
    }

    function updateTime(uint256 _startTime, uint256 _endTime) external onlyOwner {
        startTime = _startTime;
        endTime = _endTime;
    }

    function setPrizePool(uint256 _prizePool) external onlyOwner {
        prizePool = _prizePool;
    }
}
