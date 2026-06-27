// scripts/distributeLeaderboard.js — distribute 5000 FanPoints to 2 addresses
const { ethers } = require("hardhat");

const LEADERBOARD = "0x6ecF5446148940C5F249e1f1E096e90e10D04C76";
const FACTORY     = "0x5AE05311B879b47A48403A73a3FF551b4860D47D";
const FANPOINTS   = "0xAb4e8acc61789d7094Eed0C6Fa167Ab1B2574b77";

const RECIPIENTS = [
  "0x326c4E43e57446e18F36EFde318a3E22CD74F984",
  "0xBD9ecdDFBbb617b372F9E2f4F6b356E1e1c8958d",
];

async function main() {
  const factory = await ethers.getContractAt("Factory", FACTORY);
  const fp = await ethers.getContractAt("FanPoints", FANPOINTS);

  const amounts = RECIPIENTS.map(() => ethers.parseEther("5000"));

  console.log("Distributing 5000 FP to each:", RECIPIENTS.join(", "));
  const tx = await factory.distributeLeaderboard(LEADERBOARD, RECIPIENTS, amounts);
  await tx.wait(2);
  console.log("Distributed ✅");

  for (const r of RECIPIENTS) {
    console.log(r, "FanPoints:", ethers.formatEther(await fp.balanceOf(r)));
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
