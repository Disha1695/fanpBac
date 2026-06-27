// scripts/fundFactory.js — deposit 1000 USDT to mint PICKX, then fund the factory with 1000 PICKX
const { ethers } = require("hardhat");

const PICKX   = "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";
const FACTORY = "0x5AE05311B879b47A48403A73a3FF551b4860D47D";
const USDT    = "0xBeFDcbea567ba10f9bC39D74A73a1753b4D731F6";

const ERC20_ABI = [
  "function approve(address,uint256) returns (bool)",
  "function balanceOf(address) view returns (uint256)",
];

async function main() {
  const [deployer] = await ethers.getSigners();
  const pickX = await ethers.getContractAt("PickX", PICKX);
  const usdt = new ethers.Contract(USDT, ERC20_ABI, deployer);

  const amount = ethers.parseEther("1000");

  // 1) approve + deposit USDT -> mints 1000 PICKX to deployer
  console.log("Approving 1000 USDT...");
  await (await usdt.approve(PICKX, amount)).wait(1);
  console.log("Depositing 1000 USDT (minting PICKX)...");
  await (await pickX.deposit(amount)).wait(2);

  // 2) transfer 1000 PICKX to the factory
  console.log("Sending 1000 PickX to Factory...");
  await (await pickX.transfer(FACTORY, amount)).wait(2);

  console.log("Factory PickX Balance:", ethers.formatEther(await pickX.balanceOf(FACTORY)));
  console.log("Done ✅");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
