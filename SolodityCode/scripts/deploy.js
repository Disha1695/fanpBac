const { ethers, upgrades } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with:", deployer.address);

  const USDT_ADDRESS = "0xBeFDcbea567ba10f9bC39D74A73a1753b4D731F6";

  // Step 1 → UserManagement
  console.log("Deploying UserManagement...");
  const UserManagement = await ethers.getContractFactory("UserManagement");
  const userManagement = await upgrades.deployProxy(
    UserManagement,
    [deployer.address, ethers.ZeroAddress, USDT_ADDRESS, deployer.address],
    { initializer: "initialize" },
  );
  await userManagement.waitForDeployment();
  const UM_ADDRESS = await userManagement.getAddress();
  console.log("UserManagement:", UM_ADDRESS);

  // Step 2 → PlayerTokenImpl
  console.log("Deploying PlayerToken Implementation...");
  const PlayerToken = await ethers.getContractFactory("PlayerToken");
  const playerTokenImpl = await PlayerToken.deploy();
  await playerTokenImpl.waitForDeployment();
  const PT_IMPL = await playerTokenImpl.getAddress();
  console.log("PlayerTokenImpl:", PT_IMPL);

  // Step 3 → LeaderboardImpl
  console.log("Deploying Leaderboard Implementation...");
  const Leaderboard = await ethers.getContractFactory("Leaderboard");
  const leaderboardImpl = await Leaderboard.deploy();
  await leaderboardImpl.waitForDeployment();
  const LB_IMPL = await leaderboardImpl.getAddress();
  console.log("LeaderboardImpl:", LB_IMPL);

  // Step 4 → Factory
  console.log("Deploying Factory...");
  const Factory = await ethers.getContractFactory("Factory");
  const factory = await upgrades.deployProxy(
    Factory,
    [deployer.address, USDT_ADDRESS, PT_IMPL, LB_IMPL, UM_ADDRESS],
    { initializer: "initialize" },
  );
  await factory.waitForDeployment();
  const FACTORY_ADDRESS = await factory.getAddress();
  console.log("Factory:", FACTORY_ADDRESS);

  // Step 5 → PickX (factory address सकट)
  console.log("Deploying PickX...");
  const PickX = await ethers.getContractFactory("PickX");
  const pickX = await upgrades.deployProxy(
    PickX,
    [deployer.address, USDT_ADDRESS, FACTORY_ADDRESS],
    { initializer: "initialize" },
  );
  await pickX.waitForDeployment();
  const PICKX_ADDRESS = await pickX.getAddress();
  console.log("PickX:", PICKX_ADDRESS);

  // Step 6 → FanPoints (factory address सकट)
  console.log("Deploying FanPoints...");
  const FanPoints = await ethers.getContractFactory("FanPoints");
  const fanPoints = await upgrades.deployProxy(
    FanPoints,
    [deployer.address, FACTORY_ADDRESS],
    { initializer: "initialize" },
  );
  await fanPoints.waitForDeployment();
  const FANPOINTS_ADDRESS = await fanPoints.getAddress();
  console.log("FanPoints:", FANPOINTS_ADDRESS);

  // Step 7 → LiquidityPool (factory address सकट)
  console.log("Deploying LiquidityPool...");
  const LiquidityPool = await ethers.getContractFactory("LiquidityPool");
  const liquidityPool = await upgrades.deployProxy(
    LiquidityPool,
    [deployer.address, PICKX_ADDRESS, FACTORY_ADDRESS, UM_ADDRESS],
    { initializer: "initialize" },
  );
  await liquidityPool.waitForDeployment();
  const LP_ADDRESS = await liquidityPool.getAddress();
  console.log("LiquidityPool:", LP_ADDRESS);

  // Step 8 → Factory मध्ये addresses set कर
  console.log("\nSetting addresses in Factory...");

  await factory.setPickX(PICKX_ADDRESS);
  console.log("PickX set ✅");

  await factory.setFanPoints(FANPOINTS_ADDRESS);
  console.log("FanPoints set ✅");

  await factory.setLiquidityPool(LP_ADDRESS);
  console.log("LiquidityPool set ✅");

  // Step 9 → UserManagement मध्ये Factory set कर
  console.log("\nSetting Factory in UserManagement...");
  await userManagement.updateFactory(FACTORY_ADDRESS);
  console.log("Factory set in UserManagement ✅");

  // Step 10 → सगळे addresses print कर
  console.log("\n========== DEPLOYED ADDRESSES ==========");
  console.log("UserManagement :", UM_ADDRESS);
  console.log("PickX          :", PICKX_ADDRESS);
  console.log("FanPoints      :", FANPOINTS_ADDRESS);
  console.log("PlayerTokenImpl:", PT_IMPL);
  console.log("LeaderboardImpl:", LB_IMPL);
  console.log("Factory        :", FACTORY_ADDRESS);
  console.log("LiquidityPool  :", LP_ADDRESS);
  console.log("=========================================\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
