// scripts/whereRegistered.js
// Finds which UserManagement(s) the buyer is registered in, and which UM the token uses.
// Usage: PLAYER=0x4a51... BUYER=0xf7Fb... npx hardhat run scripts/whereRegistered.js --network bscTestnet

const { ethers } = require("hardhat");

const PLAYER = process.env.PLAYER || "0x4A51dBc3A5C14b87210F985cE9d32f92BA9000C4";
const BUYER  = process.env.BUYER  || "0xf7Fb81F19e9669e8002D3032E6D27ADc57fbe68a";

const PT_ABI = ["function userManagement() view returns (address)", "function factory() view returns (address)"];
const UM_ABI = ["function users(address) view returns (uint256 userId,address,uint256,address,uint256,uint256,uint256,uint256)"];

// Every UserManagement address we know of across deployments + env.
const CANDIDATE_UMS = {
  "networks.json (current)": "0x52935DF7174c88f4FB6c688399f6647C1e98efC6",
  "old token 0x3f26 UM":     "0xd639B36e08aFee7007B4C3c32d505C762573D798",
  "env USER_CONTRACT":       process.env.USER_CONTRACT || "",
  "env UM_ADDRESS":          process.env.UM_ADDRESS || "",
};

async function code(a){ return a && a!==ethers.ZeroAddress ? (await ethers.provider.getCode(a))!=="0x" : false; }

async function checkUM(label, addr) {
  if (!addr) return;
  if (!(await code(addr))) { console.log(`  ${label} (${addr}): no code`); return; }
  try {
    const um = new ethers.Contract(addr, UM_ABI, ethers.provider);
    const u = await um.users(BUYER);
    console.log(`  ${label} (${addr}): userId=${u.userId}  ${u.userId===0n ? "❌ NOT here" : "✅ REGISTERED here"}`);
  } catch (e) {
    console.log(`  ${label} (${addr}): users() reverted (${e.shortMessage||e.message})`);
  }
}

async function main() {
  console.log("Buyer:", BUYER, "\nToken:", PLAYER);

  const pt = new ethers.Contract(PLAYER, PT_ABI, ethers.provider);
  let tokenUM, tokenFactory;
  try { tokenUM = await pt.userManagement(); } catch (e) { console.log("token.userManagement() reverted"); }
  try { tokenFactory = await pt.factory(); } catch (e) {}
  console.log("\nThe token's UserManagement (the one buyTokens checks):", tokenUM);
  console.log("The token's factory:", tokenFactory);

  console.log("\n=== Is the buyer registered in each known UserManagement? ===");
  const seen = new Set();
  if (tokenUM) { await checkUM("TOKEN's UM  <-- this is the one that matters", tokenUM); seen.add(tokenUM.toLowerCase()); }
  for (const [label, addr] of Object.entries(CANDIDATE_UMS)) {
    if (addr && seen.has(addr.toLowerCase())) continue;
    await checkUM(label, addr);
    if (addr) seen.add(addr.toLowerCase());
  }
}

main().then(()=>process.exit(0)).catch((e)=>{console.error(e);process.exit(1);});
