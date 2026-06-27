import { Router } from "express";
import { privyWebhook } from "../controllers/webhookController.js";

const router = Router();

router.post("/privy", privyWebhook);

export default router;