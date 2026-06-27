// scripts/upgradePickX.js

const { ethers, upgrades } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Upgrading with:", deployer.address);

  // आधीचा deployed PickX proxy address
  const PICKX_PROXY = "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";

  // नवीन PickX contract factory
  const PickXV2 = await ethers.getContractFactory("PickX");

  console.log("Upgrading PickX...");
  const upgraded = await upgrades.upgradeProxy(PICKX_PROXY, PickXV2);
  await upgraded.waitForDeployment();

  console.log("PickX Upgraded ✅");
  console.log("Proxy Address:", await upgraded.getAddress());
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });