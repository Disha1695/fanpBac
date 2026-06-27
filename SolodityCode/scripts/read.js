// scripts/read.js — simple read-only contract reader.
// No private key, no transactions — just a provider + view calls.
//
// Usage: node scripts/read.js

const { ethers } = require("ethers");

// ---- config ------------------------------------------------------------
const RPC_URL =
  process.env.RPC_URL || "https://data-seed-prebsc-1-s1.binance.org:8545";

const CONTRACT_ADDRESS = "0x52935DF7174c88f4FB6c688399f6647C1e98efC6";

// Default ABI — only the read (view) functions you want to call.
const ABI = [
  "function totalUsers() view returns (uint256)",
  "function users(address) view returns (uint256 userId, address account, uint256 startTime, address referrer, uint256 directTeam, uint256 referralReward, uint256 totalReward, uint256 claimableReward, uint256 fanPoints)",
  "function id(uint256) view returns (address)",
];
// -----------------------------------------------------------------------

async function main() {
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, provider);

  // --- read calls ---
  const total = await contract.totalUsers();
  console.log("totalUsers:", total.toString());

  const firstAddr = await contract.id(3);
  console.log("id(1):", firstAddr);

  const u = await contract.users(firstAddr);
  console.log("user(1):", {
    userId: u.userId.toString(),
    account: u.account,
    referrer: u.referrer,
    fanPoints: u.fanPoints.toString(),
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
