import { PrivyClient } from "@privy-io/server-auth";
import { keys } from "../constants/keys.js";
import { createError, ResponseHelpers } from "../helper/response.js";

const PRIVY_APP_ID = keys.PRIVY_APP_ID;
const PRIVY_APP_SECRET = keys.PRIVY_APP_SECRET;
const PRIVY_VERIFICATION_KEY = keys.PRIVY_VERIFICATION_KEY?.replace(/\\n/g, "\n");

if (!PRIVY_APP_ID || !PRIVY_APP_SECRET)
  console.warn("⚠️ Privy environment variables not set. Auth will fail.");

const privy = new PrivyClient(PRIVY_APP_ID, PRIVY_APP_SECRET);

export const verifyPrivyToken = async (req, res, next) => {
  try {
    if (!privy || typeof privy.verifyAuthToken !== "function") {
      res.status(503).json(createError("Authentication service not available", "SERVICE_UNAVAILABLE", 503));
      return;
    }

    const authHeader = req.headers["authorization"];
    if (!authHeader) {
      res.status(401).json(ResponseHelpers.unauthorized());
      return;
    }

    const tokenParts = authHeader.split(" ");
    if (tokenParts.length !== 2 || tokenParts[0] !== "Bearer") {
      res.status(401).json(ResponseHelpers.unauthorized());
      return;
    }

    const authToken = tokenParts[1];
    if (!authToken) {
      res.status(401).json(ResponseHelpers.unauthorized());
      return;
    }

    const verifiedClaims = await privy.verifyAuthToken(authToken, PRIVY_VERIFICATION_KEY);

    req.user = verifiedClaims;
    req.privyUserId = verifiedClaims.userId;
    req.authToken = authToken;

    console.log(`✅${new Date().toLocaleString()} Auth verified successfully`);
    next();
  } catch (error) {
    console.error(`❌${new Date().toLocaleString()} Auth failed:`, error);

    if (error.message?.includes("expired")) {
      res.status(403).json(ResponseHelpers.expire());
    } else if (error.message?.includes("invalid") || error.message?.includes("signature")) {
      res.status(401).json(ResponseHelpers.expire());
    } else if (error.message?.includes("verification key")) {
      res.status(500).json(ResponseHelpers.forbidden());
    } else {
      res.status(401).json(ResponseHelpers.forbidden());
    }
  }
};

export const Auth = verifyPrivyToken;