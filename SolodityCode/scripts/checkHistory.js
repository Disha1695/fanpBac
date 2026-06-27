// scripts/checkHistory.js
//
// Shows the deposit/redeem history (fundFlows) recorded in UserManagement for a user.
//
// Required env:
//   UM_ADDRESS -> UserManagement proxy (read from .env)
// Optional env:
//   TARGET -> user address to inspect (default: signers[1], i.e. user 2)

const { ethers } = require("hardhat");

const KIND = { 1: "DEPOSIT (USDT -> PICKX)", 2: "REDEEM (PICKX -> USDT)" };

async function main1() {
  const umAddr = process.env.UM_ADDRESS;
  if (!umAddr) throw new Error("Set UM_ADDRESS (it's in your .env).");

  const signers = await ethers.getSigners();
  const target = process.env.TARGET || (signers[1] ?? signers[0]).address;

  const um = await ethers.getContractAt("UserManagement", umAddr);

  // Pull a page of fund flows (0..100).
  const flows = await um.getFundFlows(target, 0, 100);

  console.log("Deposit/redeem history for:", target);
  console.log("Total entries:", flows.length, "\n");

  if (flows.length === 0) {
    console.log("(no deposits or redeems recorded yet)");
    return;
  }

  let totalDeposited = 0n;
  let totalRedeemed = 0n;
  flows.forEach((f, i) => {
    const kind = Number(f.kind);
    const amt = ethers.formatUnits(f.amount, 18);
    const when = new Date(Number(f.time) * 1000).toISOString();
    console.log(`#${i + 1}  ${KIND[kind] || `kind ${kind}`}  | amount: ${amt}  | time: ${when}`);
    if (kind === 1) totalDeposited += f.amount;
    if (kind === 2) totalRedeemed += f.amount;
  });

  console.log("\n----- Summary -----");
  console.log("Total deposited:", ethers.formatUnits(totalDeposited, 18), "USDT");
  console.log("Total redeemed :", ethers.formatUnits(totalRedeemed, 18), "USDT");
}

async function main() {
  const umAddr = process.env.UM_ADDRESS;
  if (!umAddr) throw new Error("Set UM_ADDRESS (it's in your .env).");

  const signers = await ethers.getSigners();
  const target = process.env.TARGET || (signers[1] ?? signers[0]).address;

  const um = await ethers.getContractAt("UserManagement", umAddr);
  const users = await um.users("0x0C3fCF5F627Fd2dcc643c9db1EE7e129B090acc5");
  console.log(users);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });

// // scripts/checkBalance.js मध्ये user2 add कर

// const signers = await ethers.getSigners();
// const user2   = signers[1];
// console.log("User 2:", user2.address);

// const usdtBal  = await usdt.balanceOf(user2.address);
// const pickxBal = await pickX.balanceOf(user2.address);
// const bnbBal   = await ethers.provider.getBalance(user2.address);

// console.log("BNB   :", ethers.formatEther(bnbBal));
// console.log("USDT  :", ethers.formatEther(usdtBal));
// console.log("PickX :", ethers.formatEther(pickxBal));