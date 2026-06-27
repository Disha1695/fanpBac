import { Router } from "express";
import { me, logout } from "../controllers/authController.js";
import { requirePrivy } from "../middleware/authMiddleware.js";
import { privyWebhook } from "../controllers/webhookController.js";

const router = Router();

router.get("/me", requirePrivy, me);
router.post("/logout", requirePrivy, logout);
router.post("/webhooks/privy", privyWebhook);

export default router;
