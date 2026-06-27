import { Wallet } from "ethers";
import { db } from "../config/db.js";
import { customAlphabet } from "nanoid";
import { encrypt } from "../utils/crypto.js";

// Only letters (upper + lower), no numbers or symbols
const ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

async function generateUniqueUserCode(conn) {
  let attempts = 0;

  while (attempts < 5) {
    const code = customAlphabet(ALPHABET, 6)();
    const [[existing]] = await conn.execute(
      "SELECT id FROM tbl_users WHERE usercode = ?",
      [code]
    );
    if (!existing) return code;
    attempts++;
  }

  // Fallback — 8 letters
  return customAlphabet(ALPHABET, 8)();
}

export async function upsertUser(privyUser) {
  const privyDid = privyUser?.id;

  if (!privyDid) {
    throw new Error("privyUser.id is required");
  }

  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    const [[existingUser]] = await conn.execute(
      "SELECT id, system_account, usercode FROM tbl_users WHERE privy_id = ? FOR UPDATE",
      [privyDid]
    );

    if (!existingUser) {
      const wallet   = Wallet.createRandom();
      const userCode = await generateUniqueUserCode(conn);

      await conn.execute(
        `INSERT INTO tbl_users
           (privy_id, usercode, system_account, acc_priv_key)
         VALUES (?, ?, ?, ?)`,
        [
          privyDid,
          userCode,
          wallet.address,
          encrypt(wallet.privateKey),
        ]
      );

      console.log(`[userServices] ✅ New user | did: ${privyDid} | code: ${userCode} | wallet: ${wallet.address}`);

    } else {

      if (!existingUser.system_account) {
        const wallet = Wallet.createRandom();
        await conn.execute(
          `UPDATE tbl_users
             SET system_account = ?,
                 acc_priv_key   = ?
           WHERE privy_id = ?`,
          [wallet.address, encrypt(wallet.privateKey), privyDid]
        );
        console.log(`[userServices] 🔧 Patched wallet for: ${privyDid}`);
      }

      if (!existingUser.usercode) {
        const userCode = await generateUniqueUserCode(conn);
        await conn.execute(
          "UPDATE tbl_users SET usercode = ? WHERE privy_id = ?",
          [userCode, privyDid]
        );
        console.log(`[userServices] 🔧 Patched usercode for: ${privyDid}`);
      }
    }

    await conn.commit();
    return await getUserByPrivyDid(privyDid);

  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function getUserByPrivyDid(privyDid) {
  const [[user]] = await db.execute(
    "SELECT * FROM tbl_users WHERE privy_id = ?",
    [privyDid]
  );
  return user || null;
}