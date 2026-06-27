import crypto from "crypto";
import "dotenv/config";

// 32-byte (256-bit) key, provided as 64 hex chars in WALLET_ENC_KEY.
const KEY_HEX = process.env.WALLET_ENC_KEY;

if (!KEY_HEX || KEY_HEX.length !== 64) {
  throw new Error(
    "WALLET_ENC_KEY must be set in .env as 64 hex characters (32 bytes)",
  );
}

const KEY = Buffer.from(KEY_HEX, "hex");
const ALGORITHM = "aes-256-gcm";

/**
 * Encrypts a string with AES-256-GCM.
 * Output format: "<iv>:<authTag>:<ciphertext>" (all hex).
 */
export function encrypt(plainText) {
  if (plainText == null) return null;

  const iv = crypto.randomBytes(12); // 96-bit IV, recommended for GCM
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);

  const encrypted = Buffer.concat([
    cipher.update(String(plainText), "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Reverses encrypt(). Returns the original plain text.
 */
export function decrypt(payload) {
  if (payload == null) return null;

  const [ivHex, authTagHex, dataHex] = String(payload).split(":");
  if (!ivHex || !authTagHex || !dataHex) {
    throw new Error("Invalid encrypted payload format");
  }

  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    KEY,
    Buffer.from(ivHex, "hex"),
  );
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}
