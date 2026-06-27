// src/workers/chainSyncWorker.js
//
// Standalone worker: polls the subgraph and writes new on-chain data into MySQL.
// Run separately from the API:  npm run sync
//
// Env: SUBGRAPH_URL (required), SYNC_INTERVAL_MS (default 15000)

import "dotenv/config";
import { initCursors, runSyncOnce } from "../services/chainSyncService.js";

const INTERVAL_MS = parseInt(process.env.SYNC_INTERVAL_MS || "15000", 10);

async function tick() {
  try {
    const r = await runSyncOnce();
    const total = Object.values(r).reduce((a, b) => a + b, 0);
    if (total > 0) console.log("[chainSync] wrote:", r);
  } catch (err) {
    console.error("[chainSync] error:", err.message);
  }
}

async function start() {
  if (!process.env.SUBGRAPH_URL) {
    console.error("[chainSync] SUBGRAPH_URL is not set in .env — aborting.");
    process.exit(1);
  }
  await initCursors();
  console.log(`[chainSync] started — polling every ${INTERVAL_MS}ms → ${process.env.SUBGRAPH_URL}`);
  await tick();
  setInterval(tick, INTERVAL_MS);
}

start();
