// scripts/scanPlayers.js
// Lists every token in tbl_contract_players and checks which factory each points to.
// Flags tokens wired to anything other than the live factory.
//
// Usage: node scripts/scanPlayers.js

import { ethers } from "ethers";
import { keys } from "../constants/keys.js";
import { getQueryData_football } from "../config/db.js";

const LIVE_FACTORY = "0x5AE05311B879b47A48403A73a3FF551b4860D47D".toLowerCase();
const PT_ABI = ["function factory() view returns (address)", "function symbol() view returns (string)"];

async function main() {
  const rows = await getQueryData_football(
    `SELECT * FROM tbl_contract_players`
  );
  console.log(`Found ${rows.length} rows in tbl_contract_players\n`);

  // Detect the column holding the token address.
  const sample = rows[0] || {};
  const addrCol = ["token_address", "tokenAddress", "contract_address", "address", "player_token"]
    .find((c) => c in sample) || Object.keys(sample).find((k) => /address|token/i.test(k));
  console.log("Using address column:", addrCol, "\n");

  const provider = new ethers.JsonRpcProvider(keys.RPC_URL);

  for (const r of rows) {
    const addr = r[addrCol];
    if (!addr || !ethers.isAddress(addr)) { console.log(`id=${r.id}  ${addr}  ❓ not an address`); continue; }
    const c = new ethers.Contract(addr, PT_ABI, provider);
    let fac = "REVERT", sym = "?";
    try { fac = await c.factory(); } catch {}
    try { sym = await c.symbol(); } catch {}
    const live = fac !== "REVERT" && fac.toLowerCase() === LIVE_FACTORY;
    console.log(`id=${r.id}  ${addr}  sym=${sym}  factory=${fac}  ${live ? "✅ LIVE" : "❌ DEAD/wrong"}`);
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error("❌", e.message); process.exit(1); });
