const { ethers, upgrades } = require("hardhat");

const PLACEHOLDER_USDT = "0x337610d27c682E347C9cD60BD4b3b107C9d34dDd";

async function getUserManagement(deployer) {
  const existing = process.env.UM_ADDRESS;
  if (existing) {
    console.log("Attaching to existing UserManagement:", existing);
    return ethers.getContractAt("UserManagement", existing);
  }

  console.log("No UM_ADDRESS set -> deploying a fresh UserManagement proxy...");
  const UserManagement = await ethers.getContractFactory("UserManagement");
  const um = await upgrades.deployProxy(
    UserManagement,
    [deployer.address, ethers.ZeroAddress, PLACEHOLDER_USDT, deployer.address],
    { initializer: "initialize" },
  );
  await um.waitForDeployment();
  console.log("UserManagement deployed at:", await um.getAddress());
  return um;
}

async function main() {
  const signers = await ethers.getSigners();
  const deployer = signers[0];

  // Choose which account to register:
  //   - If TARGET is set, register that exact address (its key must be loaded in hardhat.config).
  //   - Otherwise default to the last loaded signer (so adding a new key just works).
  const target = process.env.TARGET;
  let testUser;
  if (target) {
    testUser = signers.find((s) => s.address.toLowerCase() === target.toLowerCase());
    if (!testUser) {
      throw new Error(
        `No loaded private key for ${target}. Add it to .env (e.g. PRIVATE_KEY_3) and to the ` +
          `accounts array in hardhat.config.js, then fund it with tBNB.\n` +
          `Loaded accounts: ${signers.map((s) => s.address).join(", ")}`,
      );
    }
  } else {
    testUser = signers[signers.length - 1] ?? deployer;
  }

  console.log("Deployer / defaultReferrer:", deployer.address);
  console.log("Test user to register     :", testUser.address);

  const um = await getUserManagement(deployer);

  const before = await um.users(testUser.address);
  if (before.userId !== 0n) {
    console.log(
      `\n⚠️  ${testUser.address} is already registered with userId ${before.userId}. Nothing to do.`,
    );
    return;
  }

  const total = await um.totalUsers();
  const uid = process.env.USER_ID ? BigInt(process.env.USER_ID) : total + 1n;
  const referrer = deployer.address;

  console.log(`\nRegistering userId=${uid} referrer=${referrer} ...`);
  const tx = await um.connect(testUser).register(uid, referrer);
  // Wait for 2 confirmations so public/load-balanced RPC nodes have the new block.
  const receipt = await tx.wait(2);
  console.log(
    "Tx mined:",
    receipt.hash,
    "| gasUsed:",
    receipt.gasUsed.toString(),
  );

  // Read back with retries: public BSC RPC is load-balanced, so a read right after
  // the tx can hit a lagging node and return stale state. Retry until consistent.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let user, totalAfter, mappedAddr;
  for (let attempt = 1; attempt <= 6; attempt++) {
    user = await um.users(testUser.address);
    totalAfter = await um.totalUsers();
    mappedAddr = await um.id(uid);
    if (user.userId === uid) break;
    console.log(`  (read-back not synced yet, retry ${attempt}/6...)`);
    await sleep(3000);
  }

  console.log("\n========== REGISTERED USER ==========");
  console.log("userId        :", user.userId.toString());
  console.log("account       :", user.account);
  console.log("referrer      :", user.referrer);
  console.log("startTime     :", user.startTime.toString());
  console.log("id[uid]       :", mappedAddr);
  console.log("totalUsers    :", totalAfter.toString());
  console.log("=====================================");

  const ok =
    user.userId === uid &&
    user.account.toLowerCase() === testUser.address.toLowerCase() &&
    mappedAddr.toLowerCase() === testUser.address.toLowerCase();
  if (!ok) {
    throw new Error(
      "Verification failed: on-chain state does not match the registration (after retries).",
    );
  }
  console.log("\n✅ User registered successfully and verified on-chain.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
