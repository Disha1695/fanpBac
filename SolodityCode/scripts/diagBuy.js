// scripts/diagBuy.js
//
// Diagnoses a failing PlayerToken.buyTokens(source=1) call.
// Checks every precondition the contract requires, so we know which `require` reverts.
//
// Usage:
//   PLAYER=0x3f26... BUYER=0xf7Fb... npx hardhat run scripts/diagBuy.js --network bscTestnet

const { ethers } = require("hardhat");

const PLAYER = process.env.PLAYER || "0x3f26e8bbcfe0cec60038d40fbcdab1a034e5de5a";
const BUYER  = process.env.BUYER  || "0xf7Fb81F19e9669e8002D3032E6D27ADc57fbe68a";

const UM_ABI    = ["function users(address) view returns (uint256 userId,address,uint256,address,uint256,uint256,uint256,uint256)"];
const PT_ABI    = [
  "function userManagement() view returns (address)",
  "function factory() view returns (address)",
  "function paused() view returns (bool)",
  "function role() view returns (uint8)",
];
const FAC_ABI   = ["function liquidityPool() view returns (address)", "function pickX() view returns (address)"];
const ERC20_ABI = ["function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)"];

async function hasCode(addr) {
  if (!addr || addr === ethers.ZeroAddress) return false;
  return (await ethers.provider.getCode(addr)) !== "0x";
}

async function main() {
  const p = ethers.provider;
  console.log("Player token:", PLAYER);
  console.log("Buyer       :", BUYER);
  console.log("Player has code?:", await hasCode(PLAYER));

  const pt = new ethers.Contract(PLAYER, PT_ABI, p);

  let um, factory, paused, role;
  try { um = await pt.userManagement(); } catch (e) { console.log("❌ userManagement() reverted:", e.shortMessage || e.message); }
  try { factory = await pt.factory(); }  catch (e) { console.log("❌ factory() reverted:", e.shortMessage || e.message); }
  try { paused = await pt.paused(); }    catch (e) { console.log("❌ paused() reverted:", e.shortMessage || e.message); }
  try { role = await pt.role(); }        catch (e) { console.log("❌ role() reverted:", e.shortMessage || e.message); }

  console.log("\n=== PlayerToken config ===");
  console.log("userManagement:", um, "| has code?", await hasCode(um));
  console.log("factory       :", factory, "| has code?", await hasCode(factory));
  console.log("paused        :", paused, paused ? "❌ (buy blocked)" : "✅");
  console.log("role          :", role?.toString());

  if (await hasCode(factory)) {
    const fac = new ethers.Contract(factory, FAC_ABI, p);
    let lp, pickx;
    try { lp = await fac.liquidityPool(); } catch (e) { console.log("❌ factory.liquidityPool() reverted:", e.shortMessage || e.message); }
    try { pickx = await fac.pickX(); }      catch (e) { console.log("❌ factory.pickX() reverted:", e.shortMessage || e.message); }
    console.log("\n=== Factory wiring ===");
    console.log("liquidityPool :", lp, "| has code?", await hasCode(lp));
    console.log("pickX         :", pickx, "| has code?", await hasCode(pickx));

    if (await hasCode(pickx) && await hasCode(lp)) {
      const pk = new ethers.Contract(pickx, ERC20_ABI, p);
      console.log("\n=== Buyer PICKX (needed for source=1) ===");
      console.log("PICKX balance        :", ethers.formatEther(await pk.balanceOf(BUYER)));
      console.log("PICKX allowance -> LP :", ethers.formatEther(await pk.allowance(BUYER, lp)), "(must be > buy amount)");
    }
  }

  if (await hasCode(um)) {
    const umc = new ethers.Contract(um, UM_ABI, p);
    try {
      const u = await umc.users(BUYER);
      console.log("\n=== Registration ===");
      console.log("userId:", u.userId.toString(), u.userId === 0n ? "❌ NOT registered" : "✅ registered");
    } catch (e) {
      console.log("\n❌ userManagement.users() reverted:", e.shortMessage || e.message);
    }
  } else {
    console.log("\n❌ userManagement has NO code — this is why buyTokens reverts with empty data (0x).");
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
