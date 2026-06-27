import CryptoJS from "crypto-js";

const secret = 'FanPick-2026@Crypto!Encryption#Key$Secure%Version&1.0';


const encryptedPrivateKey =
"U2FsdGVkX18wparbWwrxo54FZFgS6tCV13nwyRbKZrUGx1Pe8S9Kqz4ZvhoBukSc/6IHvRnwcx0OK8XT6l0UIw64dANaLb0lwRxnfGKt1noOpOOXgGus2ta7soSFdmYd";

try {
  console.log("🔐 SECRET USED:", secret);
  console.log("🔒 ENCRYPTED:", encryptedPrivateKey);

  // DECRYPT RAW BYTES
  const bytes = CryptoJS.AES.decrypt(encryptedPrivateKey, secret);

  console.log("🧪 RAW BYTES:", bytes);

  // Convert to UTF8
  const decrypted = bytes.toString(CryptoJS.enc.Utf8);

  console.log("🧾 UTF8 DECRYPT:", decrypted);

  if (!decrypted || decrypted.trim() === "") {
    console.error("\n❌ Decryption failed — EMPTY STRING returned.");
    console.error("➡ This means WRONG SECRET KEY or encrypted key corrupted.\n");
    process.exit(1);
  }

  const privateKey = decrypted.startsWith("0x")
    ? decrypted
    : "0x" + decrypted;

  console.log("\n✅ FINAL PRIVATE KEY:", privateKey);

} catch (err) {
  console.error("❌ Error during decryption:", err);
}
 