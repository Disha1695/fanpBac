// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";

contract FanPoints is Initializable, ERC20Upgradeable, OwnableUpgradeable {
    address public factory;
    mapping(address => bool) public transferAllowed;
    mapping(address => bool) public burners;
    mapping(address => uint256[4]) public roleBalances;

    uint256 internal constant BPS_DEFENDER = 3000;
    uint256 internal constant BPS_MIDFIELDER = 3000;
    uint256 internal constant BPS_FORWARD = 3000;
    uint256 internal constant BPS_GOALKEEPER = 1000;

    event TransferAllowedSet(address indexed account, bool allowed);
    event BurnerSet(address indexed account, bool allowed);
    event Distributed(address indexed user, uint256 amount, uint256 defender, uint256 midfielder, uint256 forward, uint256 goalkeeper);
    event RoleSpent(address indexed user, uint8 role, uint256 amount);

    function initialize(address owner_, address factory_) external initializer {
        __ERC20_init("FanPoints", "FP");
        __Ownable_init(owner_);
        factory = factory_;
    }

    modifier onlyFactoryOrOwner() {
        require(msg.sender == factory || msg.sender == owner(), "Not authorized");
        _;
    }

    function setFactory(address factory_) external onlyOwner {
        factory = factory_;
    }

    function setTransferAllowed(address account, bool allowed) external onlyFactoryOrOwner {
        transferAllowed[account] = allowed;
        emit TransferAllowedSet(account, allowed);
    }

    function setBurner(address account, bool allowed) external onlyFactoryOrOwner {
        burners[account] = allowed;
        emit BurnerSet(account, allowed);
    }

    function mint(address to, uint256 amount) external onlyFactoryOrOwner {
        _mint(to, amount);
    }

    function distribute(address user, uint256 amount) external {
        require(transferAllowed[msg.sender], "Not allowed");
        require(user != address(0), "Zero user");
        require(amount > 0, "Zero amount");
        _transfer(msg.sender, user, amount);

        uint256 mid = (amount * BPS_MIDFIELDER) / 10000;
        uint256 fwd = (amount * BPS_FORWARD) / 10000;
        uint256 gk  = (amount * BPS_GOALKEEPER) / 10000;
        uint256 def = amount - mid - fwd - gk; // 30% + rounding remainder

        roleBalances[user][0] += def;
        roleBalances[user][1] += mid;
        roleBalances[user][2] += fwd;
        roleBalances[user][3] += gk;

        emit Distributed(user, amount, def, mid, fwd, gk);
    }

    function spend(address from, uint8 role, uint256 amount) external {
        require(burners[msg.sender], "Not burner");
        require(role < 4, "Bad role");
        require(roleBalances[from][role] >= amount, "Insufficient role FP");
        roleBalances[from][role] -= amount;
        _burn(from, amount);
        emit RoleSpent(from, role, amount);
    }

    function getRoleBalances(address user) external view returns (uint256[4] memory) {
        return roleBalances[user];
    }

function _update(address from, address to, uint256 value) internal virtual override(ERC20Upgradeable) {
        if (from != address(0) && to != address(0)) {
            require(transferAllowed[from], "Non-transferable");
        }
        super._update(from, to, value);
    }
}
