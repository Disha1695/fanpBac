// // scripts/deposit.js

// const { ethers } = require("hardhat");

// async function main() {
//   const [deployer] = await ethers.getSigners();
//   console.log("Using wallet:", deployer.address);

//   const USDT  = "0xBeFDcbea567ba10f9bC39D74A73a1753b4D731F6";
//   const PICKX = "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";

//   const usdt  = await ethers.getContractAt("IERC20", USDT);
//   const pickX = await ethers.getContractAt("PickX", PICKX);

//   const amount = ethers.parseEther("10"); // 1 USDT

//   // Before Balance
//   const usdtBefore  = await usdt.balanceOf(deployer.address);
//   const pickxBefore = await pickX.balanceOf(deployer.address);
//   console.log("\n===== Before =====");
//   console.log("USDT  :", ethers.formatEther(usdtBefore));
//   console.log("PickX :", ethers.formatEther(pickxBefore));

//   // Approve (wait for it to mine)
//   console.log("\nApproving USDT...");
//   await (await usdt.approve(PICKX, amount)).wait(1);
//   console.log("Approved ✅");

//   // Deposit (wait for 2 confirmations so reads are consistent)
//   console.log("Depositing 10 USDT...");
//   await (await pickX.deposit(amount)).wait(2);
//   console.log("Deposited ✅");

//   // After Balance — retry until the USDT read reflects the deposit (public RPC can lag)
//   const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
//   let usdtAfter = usdtBefore;
//   let pickxAfter = pickxBefore;
//   for (let i = 1; i <= 6; i++) {
//     usdtAfter  = await usdt.balanceOf(deployer.address);
//     pickxAfter = await pickX.balanceOf(deployer.address);
//     if (usdtAfter < usdtBefore) break; // balance went down -> synced
//     await sleep(3000);
//   }
//   console.log("\n===== After =====");
//   console.log("USDT  :", ethers.formatEther(usdtAfter));
//   console.log("PickX :", ethers.formatEther(pickxAfter));
// }

// main() 
//   .then(() => process.exit(0))
//   .catch((error) => {
//     console.error(error);
//     process.exit(1);
//   });



// scripts/deposit.js

const { ethers } = require("hardhat");

async function main() {
  
  const signers = await ethers.getSigners();
  const user2   = signers[1]; 
  console.log("User 2 wallet:", user2.address);

  const USDT  = "0xBeFDcbea567ba10f9bC39D74A73a1753b4D731F6";
  const PICKX = "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";

  const usdt  = await ethers.getContractAt("IERC20", USDT, user2);
  const pickX = await ethers.getContractAt("PickX", PICKX, user2);

  const amount = ethers.parseEther("10"); 

  // Before Balance
  const usdtBefore  = await usdt.balanceOf(user2.address);
  const pickxBefore = await pickX.balanceOf(user2.address);
  console.log("\n===== Before =====");
  console.log("USDT  :", ethers.formatEther(usdtBefore));
  console.log("PickX :", ethers.formatEther(pickxBefore));

  // Approve
  console.log("\nApproving USDT...");
  await (await usdt.connect(user2).approve(PICKX, amount)).wait(1);
  console.log("Approved ✅");

  // Deposit
  console.log("Depositing 10 USDT...");
  await (await pickX.connect(user2).deposit(amount)).wait(2);
  console.log("Deposited ✅");

  // After Balance
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let usdtAfter  = usdtBefore;
  let pickxAfter = pickxBefore;
  for (let i = 1; i <= 6; i++) {
    usdtAfter  = await usdt.balanceOf(user2.address);
    pickxAfter = await pickX.balanceOf(user2.address);
    if (usdtAfter < usdtBefore) break;
    await sleep(3000);
  }
  console.log("\n===== After =====");
  console.log("USDT  :", ethers.formatEther(usdtAfter));
  console.log("PickX :", ethers.formatEther(pickxAfter));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });