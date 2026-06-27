// scripts/registerUser.js
//
// Registers a DB user ON-CHAIN in UserManagement so they can trade.
// Reads the user's wallet key from tbl_users, decrypts it, and calls register().
//
// Usage:
//   node scripts/registerUser.js <dbUserId>
//   e.g. node scripts/registerUser.js 1

import { ethers } from "ethers";
import CryptoJS from "crypto-js";
import { keys } from "../constants/keys.js";
import { getQueryData_user } from "../config/db.js";
import { UserManagement_ABI } from "../constants/contract_ABI/UserManagement.js";

function decrypt(encrypted) {
  return CryptoJS.AES.decrypt(encrypted, keys.SECRET_KEY).toString(CryptoJS.enc.Utf8);
}

async function main() {
  const dbUserId = process.argv[2] || "1";

  const [row] = await getQueryData_user(
    `SELECT id, system_account, acc_priv_key FROM tbl_users WHERE id = ?`,
    [dbUserId]
  );
  if (!row) throw new Error(`No tbl_users row with id=${dbUserId}`);

  const provider = new ethers.JsonRpcProvider(keys.RPC_URL);
  const wallet = new ethers.Wallet(decrypt(row.acc_priv_key), provider);
  console.log("DB user id      :", row.id);
  console.log("Wallet (account):", wallet.address);

  const bnb = await provider.getBalance(wallet.address);
  console.log("tBNB balance    :", ethers.formatEther(bnb));
  if (bnb === 0n) throw new Error("Wallet has 0 tBNB — fund it for gas before registering.");

  const um = new ethers.Contract(keys.USER_CONTRACT, UserManagement_ABI, wallet);

  const existing = await um.users(wallet.address);
  if (existing.userId !== 0n) {
    console.log(`✅ Already registered on-chain with userId=${existing.userId}. Nothing to do.`);
    return;
  }

  // Pick a fresh on-chain uid; referrer = ZeroAddress -> contract falls back to defaultReferrer.
  const total = await um.totalUsers();
  const uid = total + 1n;
  console.log(`Registering uid=${uid} (referrer=defaultReferrer) ...`);

  const tx = await um.register(uid, ethers.ZeroAddress);
  console.log("tx sent:", tx.hash, "— waiting 2 confirmations...");
  await tx.wait(2);

  // Read back with retries (public BSC RPC is load-balanced and can lag).
  for (let i = 1; i <= 6; i++) {
    const u = await um.users(wallet.address);
    if (u.userId !== 0n) {
      console.log(`✅ Registered. on-chain userId=${u.userId}, account=${u.account}`);
      return;
    }
    console.log(`  read-back not synced yet, retry ${i}/6...`);
    await new Promise((r) => setTimeout(r, 3000));
  }
  console.log("⚠️ Tx mined but read-back still shows 0 (RPC lag). Verify again in a minute.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => { console.error("❌", e.message); process.exit(1); });
