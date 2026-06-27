// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IUserManagementPool {
    function addTrade(address user, address token, uint8 action, uint256 amount) external;
    function addReferralReward(address trader, uint256 amount) external;
}

interface IFactoryFees {
    function buyFeeBps() external view returns (uint256);
    function sellFeeBps() external view returns (uint256);
    function referralFeeBps() external view returns (uint256);
}

interface IPickXMintable {
    function mint(address to, uint256 amount) external;
}

contract LiquidityPool is Initializable, OwnableUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20 for IERC20;

    IERC20 public pickX;
    address public factory;
    address public userManagement;

    uint8 internal constant ACTION_BUY_PICKX = 1;
    uint8 internal constant ACTION_BUY_FANPOINTS = 2;
    uint8 internal constant ACTION_SELL = 5;

    struct Pool {
        uint256 reserveToken; // REAL player token reserve (18 decimals) - equals balance backing the pool
        uint256 reservePickx; // REAL PICKX reserve (18 decimals) - equals balance backing the pool
        bool exists;
    }

    mapping(address => Pool) public pools; // playerToken => Pool
    address[] public allPools;

    mapping(address => bool) public authorized;

    event PoolCreated(address indexed token, uint256 virtualReserveToken, uint256 virtualReservePickx);
    event LiquidityAdded(address indexed token, uint256 tokenAmount, uint256 pickxAmount);
    event LiquidityRemoved(address indexed token, uint256 tokenAmount, uint256 pickxAmount);
    event PickxInjected(address indexed token, address indexed from, uint256 amount);
    event Buy(address indexed user, address indexed token, uint256 pickxIn, uint256 tokenOut, uint256 fee, uint256 referral);
    event Sell(address indexed user, address indexed token, uint256 tokenIn, uint256 pickxOut, uint256 fee, uint256 referral);
    event AuthorizedSet(address indexed account, bool allowed);

    modifier onlyAuthorized() {
        require(authorized[msg.sender] || msg.sender == owner(), "Not authorized");
        _;
    }

    function initialize(address owner_, address pickX_, address factory_, address userManagement_) external initializer {
        __Ownable_init(owner_);
        __ReentrancyGuard_init();
        pickX = IERC20(pickX_);
        factory = factory_;
        userManagement = userManagement_;
        authorized[factory_] = true;
    }

    // ----------------------------------------------------------------- admin

    function setAuthorized(address account, bool allowed) external onlyOwner {
        authorized[account] = allowed;
        emit AuthorizedSet(account, allowed);
    }

    function createPool(address token, uint256 tokenAmount, uint256 pickxAmount) external onlyAuthorized nonReentrant {
        require(!pools[token].exists, "Exists");
        require(tokenAmount > 0 && pickxAmount > 0, "Bad seed");

        IERC20(token).safeTransferFrom(msg.sender, address(this), tokenAmount);
        pickX.safeTransferFrom(msg.sender, address(this), pickxAmount);

        pools[token] = Pool({reserveToken: tokenAmount, reservePickx: pickxAmount, exists: true});
        allPools.push(token);

        authorized[token] = true;
        emit AuthorizedSet(token, true);
        emit PoolCreated(token, tokenAmount, pickxAmount);
    }

    function addLiquidity(address token, uint256 tokenAmount, uint256 pickxAmount) external onlyOwner nonReentrant {
        Pool storage p = pools[token];
        require(p.exists, "No pool");
        IERC20(token).safeTransferFrom(msg.sender, address(this), tokenAmount);
        pickX.safeTransferFrom(msg.sender, address(this), pickxAmount);
        p.reserveToken += tokenAmount;
        p.reservePickx += pickxAmount;
        emit LiquidityAdded(token, tokenAmount, pickxAmount);
    }

    function removeLiquidity(address token, uint256 tokenAmount, uint256 pickxAmount, address to) external onlyOwner nonReentrant {
        Pool storage p = pools[token];
        require(p.exists, "No pool");
        require(tokenAmount <= p.reserveToken && pickxAmount <= p.reservePickx, "Exceeds");
        p.reserveToken -= tokenAmount;
        p.reservePickx -= pickxAmount;
        IERC20(token).safeTransfer(to, tokenAmount);
        pickX.safeTransfer(to, pickxAmount);
        emit LiquidityRemoved(token, tokenAmount, pickxAmount);
    }

    // ------------------------------------------------------------------ views

    function getReserves(address token) external view returns (uint256 reserveToken, uint256 reservePickx) {
        Pool storage p = pools[token];
        return (p.reserveToken, p.reservePickx);
    }

    function allPoolsLength() external view returns (uint256) {
        return allPools.length;
    }

    function getAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) public pure returns (uint256) {
        require(amountIn > 0, "Zero in");
        require(reserveIn > 0 && reserveOut > 0, "No liquidity");
        return (amountIn * reserveOut) / (reserveIn + amountIn);
    }

    function _fees() internal view returns (uint256 buyBps, uint256 sellBps, uint256 refBps) {
        IFactoryFees f = IFactoryFees(factory);
        return (f.buyFeeBps(), f.sellFeeBps(), f.referralFeeBps());
    }

    function quoteBuy(address token, uint256 pickxIn) external view returns (uint256 tokenOut) {
        Pool storage p = pools[token];
        (uint256 buyBps,,) = _fees();
        uint256 fee = (pickxIn * buyBps) / 10000;
        uint256 netIn = pickxIn - fee;
        return getAmountOut(netIn, p.reservePickx, p.reserveToken);
    }

    function quoteSell(address token, uint256 tokenIn) external view returns (uint256 pickxOut) {
        Pool storage p = pools[token];
        (, uint256 sellBps,) = _fees();
        uint256 gross = getAmountOut(tokenIn, p.reserveToken, p.reservePickx);
        uint256 fee = (gross * sellBps) / 10000;
        return gross - fee;
    }

    function quoteFanPointsBuy(address token, uint256 pickxEquivalent) external view returns (uint256 tokenOut) {
        Pool storage p = pools[token];
        return getAmountOut(pickxEquivalent, p.reservePickx, p.reserveToken);
    }

    // ------------------------------------------------------------------ swaps


    function swapPickxForToken(address token, address trader, uint256 pickxIn, uint256 minTokenOut) external onlyAuthorized nonReentrant returns (uint256 tokenOut) {
        Pool storage p = pools[token];
        require(p.exists, "No pool");
        require(trader != address(0), "Zero trader");
        require(pickxIn > 0, "Zero in");

        (uint256 buyBps,, uint256 refBps) = _fees();
        uint256 fee = (pickxIn * buyBps) / 10000;
        uint256 referral = (fee * refBps) / 10000;
        uint256 platform = fee - referral;
        uint256 netIn = pickxIn - fee;

        tokenOut = getAmountOut(netIn, p.reservePickx, p.reserveToken);
        require(tokenOut >= minTokenOut, "Slippage");
        require(tokenOut < p.reserveToken, "Insufficient liq");
        pickX.safeTransferFrom(trader, address(this), pickxIn);
        p.reservePickx += netIn;
        p.reserveToken -= tokenOut;
        if (platform > 0) pickX.safeTransfer(factory, platform);
        _payReferral(trader, referral);
        IERC20(token).safeTransfer(trader, tokenOut);
        
        IUserManagementPool(userManagement).addTrade(trader, token, ACTION_BUY_PICKX, tokenOut);
        emit Buy(trader, token, pickxIn, tokenOut, fee, referral);
    }
    
    function swapFanPointsForToken(address token, address trader, uint256 pickxEquivalent, uint256 minTokenOut) external onlyAuthorized nonReentrant returns (uint256 tokenOut) {
        Pool storage p = pools[token];
        require(p.exists, "No pool");
        require(trader != address(0), "Zero trader");
        require(pickxEquivalent > 0, "Zero in");

        (uint256 buyBps,, uint256 refBps) = _fees();
        IPickXMintable(address(pickX)).mint(address(this), pickxEquivalent);
        uint256 fee = (pickxEquivalent * buyBps) / 10000;
        uint256 referral = (fee * refBps) / 10000;
        uint256 platform = fee - referral;
        uint256 netIn = pickxEquivalent - fee;
        tokenOut = getAmountOut(netIn, p.reservePickx, p.reserveToken);
        require(tokenOut >= minTokenOut, "Slippage");
        require(tokenOut < p.reserveToken, "Insufficient liq");
        p.reservePickx += netIn;
        p.reserveToken -= tokenOut;
        if (platform > 0) pickX.safeTransfer(factory, platform);
        _payReferral(trader, referral);
        IERC20(token).safeTransfer(trader, tokenOut);

        IUserManagementPool(userManagement).addTrade(trader, token, ACTION_BUY_FANPOINTS, tokenOut);
        emit Buy(trader, token, pickxEquivalent, tokenOut, fee, referral);
    }

    function swapTokenForPickx(address token, address trader, uint256 tokenIn, uint256 minPickxOut) external onlyAuthorized nonReentrant returns (uint256 net) {
        Pool storage p = pools[token];
        require(p.exists, "No pool");
        require(trader != address(0), "Zero trader");
        require(tokenIn > 0, "Zero in");

        (, uint256 sellBps, uint256 refBps) = _fees();
        uint256 gross = getAmountOut(tokenIn, p.reserveToken, p.reservePickx);
        uint256 fee = (gross * sellBps) / 10000;
        uint256 referral = (fee * refBps) / 10000;
        uint256 platform = fee - referral;
        net = gross - fee;
        require(net >= minPickxOut, "Slippage");
        require(gross <= p.reservePickx, "Insufficient liq");
        IERC20(token).safeTransferFrom(trader, address(this), tokenIn);

        p.reserveToken += tokenIn;
        p.reservePickx -= gross; // gross = net (to trader) + platform (to Factory) + referral (to referrer)

        pickX.safeTransfer(trader, net);
        if (platform > 0) pickX.safeTransfer(factory, platform);
        _payReferral(trader, referral);

        IUserManagementPool(userManagement).addTrade(trader, token, ACTION_SELL, tokenIn);
        emit Sell(trader, token, tokenIn, net, fee, referral);
    }

    function _payReferral(address trader, uint256 referral) internal {
        if (referral > 0) {
            pickX.safeTransfer(userManagement, referral);
            IUserManagementPool(userManagement).addReferralReward(trader, referral);
        }
    }
}
