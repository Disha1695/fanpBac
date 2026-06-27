// scripts/setUsdt.js
//
// Calls PickX.setUsdt() to set/update the USDT token address. Must be run by the owner.
//
// Optional env:
//   PICKX_ADDRESS -> PickX proxy (default: known proxy / .env)
//   NEW_USDT      -> USDT token to set (default: the real bscTestnet USDT)
//
// Usage:
//   npx hardhat run scripts/setUsdt.js --network bscTestnet

const { ethers } = require("hardhat");

async function main() {
  const PICKX = process.env.PICKX_ADDRESS || "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";
  const NEW_USDT = process.env.NEW_USDT || "0xBeFDcbea567ba10f9bC39D74A73a1753b4D731F6";

  const [owner] = await ethers.getSigners();
  console.log("Owner :", owner.address);
  console.log("PickX :", PICKX);

  const pickX = await ethers.getContractAt("PickX", PICKX);

  console.log("Current PickX.usdt:", await pickX.usdt());
  console.log("Setting USDT ->", NEW_USDT);

  const tx = await pickX.setUsdt(NEW_USDT);
  await tx.wait(2);

  console.log("New PickX.usdt    :", await pickX.usdt());
  console.log("Done ✅");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
