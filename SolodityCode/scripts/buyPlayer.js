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

  if (pickxBefore == 0n) {
    console.log("\nPickX Balance 0 आहे ❌");
    return;
  }

  const amount = ethers.parseEther("10");
  const minOut = ethers.parseEther("0");

  // LiquidityPool address
  const LP = await factory.liquidityPool();
  console.log("LP:", LP);

  // Approve MaxUint256 ← Fix
  console.log("\nApproving PickX...");
  await (await pickX.connect(user2).approve(LP, ethers.MaxUint256)).wait(1);
  console.log("Approved ✅");

  // Buy
  console.log("Buying VK18...");
  await (await viratToken.connect(user2).buyTokens(amount, minOut, 1)).wait(1);
  console.log("Bought ✅");

  // After Balance
  const pickxAfter = await pickX.balanceOf(user2.address);
  const viratAfter = await viratToken.balanceOf(user2.address);
  console.log("\n===== After =====");
  console.log("PickX :", ethers.formatEther(pickxAfter));
  console.log("VK18  :", ethers.formatEther(viratAfter));
  console.log("\nVK18 मिळाले:", ethers.formatEther(viratAfter - viratBefore));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });