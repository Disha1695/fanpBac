// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IFactoryView {
    function liquidityPool() external view returns (address);
    function pickX() external view returns (address);
    function fanPoints() external view returns (address);
}

interface IFanPoints {
    function spend(address from, uint8 role, uint256 amount) external;
}

interface ILiquidityPool {
    function swapPickxForToken(address token, address trader, uint256 pickxIn, uint256 minTokenOut) external returns (uint256 tokenOut);
    function swapFanPointsForToken(address token, address trader, uint256 pickxEquivalent, uint256 minTokenOut) external returns (uint256 tokenOut);
    function swapTokenForPickx(address token, address trader, uint256 tokenIn, uint256 minPickxOut) external returns (uint256 net);
    function getReserves(address token) external view returns (uint256 reserveToken, uint256 reservePickx);
}

interface IUserManagement {
    function users(address user) external view returns (
        uint256 userId,
        address,
        uint256,
        address,
        uint256,
        uint256,
        uint256,
        uint256
    );
}

contract PlayerToken is Initializable, ERC20Upgradeable, OwnableUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20 for IERC20;

    IERC20 public usdt;
    address public factory;
    address public userManagement;

    // NOTE: set inside initialize(), not inline — inline initializers run in the
    // constructor, which EIP-1167 clones do NOT execute, so clones would see 0.
    uint256 public initialSupply;
    uint256 public factoryAllocation;

    bool public paused;
    mapping(address => bool) public transferAllowed;

    /// @notice Player role: 0 = defender, 1 = midfielder, 2 = forward, 3 = goalkeeper.
    ///         Fanpoints buys spend from the buyer's matching role bucket.
    uint8 public role;

    struct Player {
        uint256 playerId;
        uint256 createdAt;
        uint256 basePrice;
        uint256 maxMultiplier;
        uint256 referenceShares;
        uint256 ipoStart;
        uint256 ipoEnd;
        uint256 ipoCap;
        uint256 ipoMinted;
        uint256 totalSupply;
        bool active;
    }

    Player public player;

    event TransferAllowedSet(address indexed account, bool allowed);
    event Minted(address indexed to, uint256 amount);
    event BuyTokens(address indexed user, uint256 tokenOut, uint8 source);
    event SellTokens(address indexed user, uint256 tokenIn, uint256 pickxOut);

    modifier notPaused() {
        require(!paused, "Paused");
        _;
    }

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
    ) external initializer {
        __ERC20_init(name_, symbol_);
        __Ownable_init(factory_);
        __ReentrancyGuard_init();

        require(role_ < 4, "Bad role");
        factory = factory_;
        usdt = IERC20(usdt_);
        userManagement = userManagement_;
        role = role_;

        initialSupply = 2000000 ether;
        factoryAllocation = 100000 ether;

        player = Player({
            playerId: playerId_,
            createdAt: block.timestamp,
            basePrice: basePrice_,
            maxMultiplier: maxMultiplier_,
            referenceShares: referenceShares_,
            ipoStart: ipoStart_,
            ipoEnd: ipoEnd_,
            ipoCap: ipoCap_,
            ipoMinted: 0,
            totalSupply: 0,
            active: true
        });

        _mint(factory_, initialSupply);
        player.totalSupply += initialSupply / 1e18;
    }

    function pause(bool p) external onlyOwner {
        paused = p;
        player.active = !p;
    }

    function setTransferAllowed(address account, bool allowed) external onlyOwner {
        transferAllowed[account] = allowed;
        emit TransferAllowedSet(account, allowed);
    }

    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
        player.totalSupply += amount / 1e18;
        emit Minted(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            require(transferAllowed[from] || transferAllowed[to], "Non-transferable");
        }
        super._update(from, to, value);
    }

    // -------------------------------------------------------------- trading


    function buyTokens(uint256 _amount, uint256 _minAmt, uint8 _source) external nonReentrant notPaused {
        (uint256 userId,,,,,,,) = IUserManagement(userManagement).users(msg.sender);
        require(userId != 0, "Not registered");
        require(_amount > 0, "Zero amount");
        address lp = IFactoryView(factory).liquidityPool();
        require(lp != address(0), "No pool");
        uint256 tokenOut;
        if (_source == 1) {
            tokenOut = ILiquidityPool(lp).swapPickxForToken(address(this), msg.sender, _amount, _minAmt);
        } else if (_source == 2) {
            address fp = IFactoryView(factory).fanPoints();
            require(fp != address(0), "No fanpoints");
            uint256 pickxEquivalent = _amount / 10;
            require(pickxEquivalent > 0, "Too few points");
            // Spend from the buyer's bucket matching THIS player's role.
            IFanPoints(fp).spend(msg.sender, role, _amount);
            tokenOut = ILiquidityPool(lp).swapFanPointsForToken(address(this), msg.sender, pickxEquivalent, _minAmt);
        } else {
            revert("Invalid source");
        }

        emit BuyTokens(msg.sender, tokenOut, _source);
    }

    function sellTokens(uint256 tokenAmount, uint256 minPickxOut) external nonReentrant notPaused {
        (uint256 userId,,,,,,,) = IUserManagement(userManagement).users(msg.sender);
        require(userId != 0, "Not registered");
        require(tokenAmount > 0, "Zero amount");

        address lp = IFactoryView(factory).liquidityPool();
        require(lp != address(0), "No pool");
        uint256 net = ILiquidityPool(lp).swapTokenForPickx(address(this), msg.sender, tokenAmount, minPickxOut);
        emit SellTokens(msg.sender, tokenAmount, net);
    }
}
