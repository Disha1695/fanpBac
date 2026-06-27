import { Webhook } from "svix";
import { db } from "../config/db.js";
import { upsertUser } from "../services/userServices.js";
import "dotenv/config";

const PRIVY_WEBHOOK_SECRET = process.env.PRIVY_WEBHOOK_SECRET;

if (!PRIVY_WEBHOOK_SECRET) {
  throw new Error("PRIVY_WEBHOOK_SECRET must be set in .env");
}

export async function privyWebhook(req, res) {
  // console.log("[webhook] 🔥 Hit!");
  // console.log("[webhook] Method:", req.method);
  // console.log("[webhook] Path:", req.path);
  // console.log("[webhook] svix-id:", req.headers["svix-id"]);
  // console.log("[webhook] rawBody exists:", !!req.rawBody);
  const svixId = req.headers["svix-id"];
  const svixTimestamp = req.headers["svix-timestamp"];
  const svixSignature = req.headers["svix-signature"];

  console.log("[webhook] svix-id:", svixId);

  if (!svixId || !svixTimestamp || !svixSignature) {
    console.warn("[webhook] Missing SVIX headers");
    return res.status(400).json({ error: "Missing SVIX headers" });
  }
  let event;
  try {
    const wh = new Webhook(PRIVY_WEBHOOK_SECRET);
    event = wh.verify(req.rawBody, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
  } catch (err) {
    console.error("[webhook] ❌ Signature verification failed:", err.message);
    return res.status(401).json({ error: "Invalid webhook signature" });
  }
  const type = event.type;
  const privyUser = event.user ?? event.data?.user ?? event.data ?? null;
  const privyDid = privyUser?.id ?? null;

  console.log(`[webhook] ✅ Verified event: ${type} | did: ${privyDid}`);

  try {
    switch (type) {
      case "user.created":
        await handleUserCreated(privyUser);
        break;
      case "user.updated":
        await handleUserUpdated(privyUser);
        break;
      case "user.deleted":
        await handleUserDeleted(privyUser);
        break;
      case "privy.test":
        console.log("[webhook] privy.test ping received ✓");
        break;
      default:
        console.log(`[webhook] Unhandled event type: ${type}`);
    }
  } catch (err) {
    console.error(`[webhook] ❌ Handler error for ${type}:`, err.message);
  }

  return res.status(200).json({ received: true });
}

async function handleUserCreated(privyUser) {
  console.log("[webhook] user.created →", {
    id: privyUser.id,
    accounts: (privyUser.linked_accounts ?? []).map((a) => a.type),
  });

  await upsertUser(privyUser);
  console.log(`[webhook] ✅ User stored: ${privyUser.id}`);
}

async function handleUserUpdated(privyUser) {
  console.log("[webhook] user.updated →", privyUser.id);

  await upsertUser(privyUser);
  console.log(`[webhook] ✅ User updated: ${privyUser.id}`);
}

async function handleUserDeleted(privyUser) {
  const privyDid = privyUser?.id;
  console.log("[webhook] user.deleted →", privyDid);

  if (privyDid) {
    await db.execute(
      "UPDATE tbl_users SET isBlocked = 1 WHERE privy_id = ?",
      [privyDid],
    );
    console.log(`[webhook] ✅ User soft-deleted: ${privyDid}`);
  }
}
