// scripts/sellPlayer.js

const { ethers } = require("hardhat");

async function main() {
  const signers = await ethers.getSigners();
  const user2   = signers[1];
  console.log("User 2 wallet:", user2.address);

  const PICKX       = "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";
  const VIRAT_TOKEN = "0x45cc1aFfFc367756c8f35c61399498ce415e6283";
  const FACTORY     = "0x5AE05311B879b47A48403A73a3FF551b4860D47D";

  const pickX      = await ethers.getContractAt("PickX", PICKX, user2);
  const viratToken = await ethers.getContractAt("PlayerToken", VIRAT_TOKEN, user2);
  const factory    = await ethers.getContractAt("Factory", FACTORY, user2);

  // Before Balance
  const pickxBefore = await pickX.balanceOf(user2.address);
  const viratBefore = await viratToken.balanceOf(user2.address);
  console.log("\n===== Before =====");
  console.log("PickX :", ethers.formatEther(pickxBefore));
  console.log("VK18  :", ethers.formatEther(viratBefore));

  if (viratBefore == 0n) {
    console.log("\nVK18 Balance 0 आहे ❌");
    console.log("आधी buyPlayer.js run कर");
    return;
  }

  // सगळे VK18 विकतो
  const sellAmount = viratBefore;
  const minPickx   = ethers.parseEther("0");

  // LiquidityPool address
  const LP = await factory.liquidityPool();
  console.log("LP:", LP);

  // VK18 Approve
  console.log("\nApproving VK18...");
  await (await viratToken.connect(user2).approve(LP, ethers.MaxUint256)).wait(1);
  console.log("Approved ✅");

  // Sell
  console.log("Selling VK18...");
  await (await viratToken.connect(user2).sellTokens(sellAmount, minPickx)).wait(1);
  console.log("Sold ✅");

  // After Balance
  const pickxAfter = await pickX.balanceOf(user2.address);
  const viratAfter = await viratToken.balanceOf(user2.address);
  console.log("\n===== After =====");
  console.log("PickX :", ethers.formatEther(pickxAfter));
  console.log("VK18  :", ethers.formatEther(viratAfter));
  console.log("\nPickX मिळाले:", ethers.formatEther(pickxAfter - pickxBefore));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });