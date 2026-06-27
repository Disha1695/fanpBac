// scripts/diagWithdraw.js
//
// Diagnoses the "pool holds 0 USDT" withdraw error.
// Prints the 3 things that must line up for factory.swap -> PickX.redeem to work:
//   1. Factory.usdt() == PickX.usdt() == the real USDT
//   2. The factory actually HOLDS USDT (it is the treasury)
//   3. PICKX supply is backed by that USDT
//
// Usage:
//   npx hardhat run scripts/diagWithdraw.js --network bscTestnet

const { ethers } = require("hardhat");

const PICKX   = process.env.PICKX_ADDRESS || "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b";
const FACTORY = process.env.FACTORY_ADDRESS || "0x5AE05311B879b47A48403A73a3FF551b4860D47D";
const REAL_USDT = process.env.NEW_USDT || "0xBeFDcbea567ba10f9bC39D74A73a1753b4D731F6";

const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
];

async function main() {
  const [me] = await ethers.getSigners();
  const pickX = await ethers.getContractAt("PickX", PICKX);
  const factory = await ethers.getContractAt("Factory", FACTORY);

  const factoryUsdt = await factory.usdt();
  const pickxUsdt   = await pickX.usdt();

  // Read the balance of whatever token the FACTORY thinks is USDT (that is what swap pays out).
  const usdtAtFactory = new ethers.Contract(factoryUsdt, ERC20_ABI, ethers.provider);
  const usdtReal      = new ethers.Contract(REAL_USDT, ERC20_ABI, ethers.provider);
  const pickxErc      = new ethers.Contract(PICKX, ERC20_ABI, ethers.provider);

  console.log("=== ADDRESSES ===");
  console.log("Real USDT (expected):", REAL_USDT);
  console.log("Factory.usdt()      :", factoryUsdt);
  console.log("PickX.usdt()        :", pickxUsdt);
  console.log("Match expected?     :",
    factoryUsdt.toLowerCase() === REAL_USDT.toLowerCase() &&
    pickxUsdt.toLowerCase()   === REAL_USDT.toLowerCase() ? "✅ YES" : "❌ NO — mismatch!");

  console.log("\n=== TREASURY BALANCE (token Factory.usdt points to) ===");
  console.log("USDT held by FACTORY :", ethers.formatEther(await usdtAtFactory.balanceOf(FACTORY)));
  console.log("USDT held by PickX   :", ethers.formatEther(await usdtAtFactory.balanceOf(PICKX)));

  console.log("\n=== BACKING CHECK ===");
  console.log("PICKX total supply   :", ethers.formatEther(await pickxErc.totalSupply()));
  console.log("Real USDT in FACTORY :", ethers.formatEther(await usdtReal.balanceOf(FACTORY)));

  console.log("\n=== YOUR WALLET ===");
  console.log("Wallet               :", me.address);
  console.log("Your real USDT       :", ethers.formatEther(await usdtReal.balanceOf(me.address)));
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
