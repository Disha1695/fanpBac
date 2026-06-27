import "dotenv/config";
import express from "express";

import authRoutes from "./src/routes/authRoutes.js";
import { testConnection } from "./src/config/db.js";
import "./src/services/subgraphSync.service.js";
const app = express();
const PORT = process.env.PORT || 3000;

// Parse JSON for all routes. The `verify` hook also stashes the exact raw request
// bytes on req.rawBody — svix needs the raw payload to verify the webhook signature.
// (Doing it here, not with a "/webhooks/" mount, avoids Express path-matching pitfalls.)
app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api", authRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.use((err, _req, res, _next) => {
  console.error("[app] Unhandled error:", err.message);
  res.status(500).json({ error: "Internal server error" });
});

async function start() {
  await testConnection();

  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`POST /webhooks/`);
  });
}

start();
