// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IFactoryUM {
    function userManagement() external view returns (address);
}

interface IUserManagementDeposits {
    function recordDeposit(address user, uint256 amount) external;
}

contract PickX is Initializable, ERC20Upgradeable, OwnableUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20 for IERC20;

    IERC20 public usdt;
    address public factory;

    mapping(address => bool) public minters;

    event Deposited(address indexed user, uint256 amount);
    event Redeemed(address indexed from, address indexed to, uint256 amount);
    event ProtocolMinted(address indexed to, uint256 amount);
    event MinterSet(address indexed account, bool allowed);

    function initialize(address owner_, address usdt_, address _factory) external initializer {
        __ERC20_init("PickX", "PICKX");
        __Ownable_init(owner_);
        __ReentrancyGuard_init();
        usdt = IERC20(usdt_);
        factory = _factory;
    }

    function deposit(uint256 amount) external nonReentrant {
        require(amount > 0, "Zero amount");
        usdt.safeTransferFrom(msg.sender, address(this), amount);
        usdt.safeTransfer(factory, amount);
        _mint(msg.sender, amount);

        // Record the deposit history in UserManagement.
        address um = IFactoryUM(factory).userManagement();
        IUserManagementDeposits(um).recordDeposit(msg.sender, amount);

        emit Deposited(msg.sender, amount);
    }

    function setMinter(address account, bool allowed) external {
        require(msg.sender == factory, "Unauthorized");
        minters[account] = allowed;
        emit MinterSet(account, allowed);
    }

    function setUsdt(address _usdt) external onlyOwner {
        require(_usdt != address(0), "Zero usdt");
        usdt = IERC20(_usdt);
    }


    function mint(address to, uint256 amount) external {
        require(msg.sender == factory || minters[msg.sender], "Unauthorized");
        require(to != address(0), "Zero to");
        require(amount > 0, "Zero amount");
        _mint(to, amount);
        emit ProtocolMinted(to, amount);
    }

    function redeem(uint256 amount, address to) external nonReentrant {
        require(msg.sender == factory, "Unauthorized");
        require(amount > 0, "Zero amount");
        require(to != address(0), "Zero to");
        _burn(address(this), amount);
        usdt.safeTransfer(to, amount);
        emit Redeemed(msg.sender, to, amount);
    }
}
