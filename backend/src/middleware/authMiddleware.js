import { PrivyClient } from "@privy-io/node";
import "dotenv/config";

const PRIVY_APP_ID           = process.env.PRIVY_APP_ID;
const PRIVY_APP_SECRET       = process.env.PRIVY_APP_SECRET;
const PRIVY_VERIFICATION_KEY = process.env.PRIVY_VERIFICATION_KEY; 

if (!PRIVY_APP_ID || !PRIVY_APP_SECRET) {
  throw new Error("PRIVY_APP_ID and PRIVY_APP_SECRET must be set in .env");
}
export const privy = new PrivyClient({
  appId:     PRIVY_APP_ID,
  appSecret: PRIVY_APP_SECRET,
  ...(PRIVY_VERIFICATION_KEY && { jwtVerificationKey: PRIVY_VERIFICATION_KEY }),
});

export async function requirePrivy(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Missing Privy access token" });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: "Missing Privy access token" });
    }

    // @privy-io/node exposes verification via the auth utils, not on the client
    // directly. verifyAccessToken validates the JWT against the app's JWKS /
    // verification key and returns the payload ({ app_id, user_id, ... }).
    req.privyUser = await privy.utils().auth().verifyAccessToken(token);
    next();
  } catch (err) {
    console.error("[requirePrivy] Token verification failed:", err.message);
    return res.status(401).json({ error: "Invalid or expired Privy token" });
  }
}