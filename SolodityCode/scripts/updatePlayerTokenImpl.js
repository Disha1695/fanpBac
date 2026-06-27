// scripts/updatePlayerTokenImpl.js
// Deploys a fresh PlayerToken implementation (with the clone-safe initialize fix)
// and points the factory at it via setPlayerTokenImpl().
const { ethers } = require("hardhat");

const FACTORY = "0x5AE05311B879b47A48403A73a3FF551b4860D47D";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deployer:", deployer.address);

  console.log("Deploying new PlayerToken implementation...");
  const PlayerToken = await ethers.getContractFactory("PlayerToken");
  const impl = await PlayerToken.deploy();
  await impl.waitForDeployment();
  const implAddr = await impl.getAddress();
  console.log("New PlayerToken impl:", implAddr);

  const factory = await ethers.getContractAt("Factory", FACTORY);
  console.log("Setting factory.playerTokenImpl...");
  await (await factory.setPlayerTokenImpl(implAddr)).wait(2);

  console.log("factory.playerTokenImpl now:", await factory.playerTokenImpl());
  console.log("Done ✅");
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
