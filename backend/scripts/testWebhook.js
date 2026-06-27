// // backend/scripts/testWebhook.js
// //
// // Sends a properly-signed (svix) user.created webhook straight to your local
// // endpoint — bypassing Privy + ngrok — to prove the backend handles it.
// //
// //   node scripts/testWebhook.js
// //
// // Needs PRIVY_WEBHOOK_SECRET in .env and the API running (npm run dev).

// import "dotenv/config";
// import crypto from "crypto";

// const URL = process.env.TEST_WEBHOOK_URL || "http://localhost:3000/webhooks/privy";
// const secret = process.env.PRIVY_WEBHOOK_SECRET;
// if (!secret) {
//   console.error("PRIVY_WEBHOOK_SECRET not set in .env");
//   process.exit(1);
// }

// // svix signing secret format: "whsec_<base64>"
// const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");

// const id = "msg_test_" + Math.floor(Math.random() * 1e9);
// const timestamp = Math.floor(Date.now() / 1000).toString();
// const payload = JSON.stringify({
//   type: "user.created",
//   user: {
//     id: "did:privy:localtest" + Math.floor(Math.random() * 1e6),
//     created_at: Math.floor(Date.now() / 1000),
//     linked_accounts: [
//       {
//         type: "wallet",
//         address: "0x000000000000000000000000000000000000dEaD",
//         chain_type: "ethereum",
//         wallet_client_type: "metamask",
//       },
//     ],
//   },
// });

// const signature = crypto
//   .createHmac("sha256", key)
//   .update(`${id}.${timestamp}.${payload}`)
//   .digest("base64");

// const res = await fetch(URL, {
//   method: "POST",
//   headers: {
//     "Content-Type": "application/json",
//     "svix-id": id,
//     "svix-timestamp": timestamp,
//     "svix-signature": `v1,${signature}`,
//   },
//   body: payload,
// });

// console.log("HTTP", res.status);
// console.log(await res.text());
// console.log("\nNow check: SELECT * FROM fanpick_user.tbl_users ORDER BY id DESC LIMIT 1;");
