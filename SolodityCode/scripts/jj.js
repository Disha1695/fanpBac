// scripts/getBlockNumber.js

const { ethers } = require("hardhat");

async function main() {
  const block = await ethers.provider.getBlockNumber();
  console.log("Current Block:", block);

  // Factory deployment transaction
  const FACTORY = "0x5AE05311B879b47A48403A73a3FF551b4860D47D";
  const code = await ethers.provider.getCode(FACTORY);
  console.log("Factory exists:", code !== "0x");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });