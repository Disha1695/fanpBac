// src/services/subgraphSync.service.js

import "dotenv/config";
import axios from "axios";
import { db } from "../config/db.js";

const SUBGRAPH_URL = process.env.SUBGRAPH_URL;
const API_KEY      = process.env.GRAPH_API_KEY;
const POLL_MS      = 10000;

// ─────────────────────────────────────
// Query Helper
// ─────────────────────────────────────
async function querySubgraph(query) {
  const res = await axios.post(
    SUBGRAPH_URL,
    { query },
    {
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${API_KEY}`
      }
    }
  );
  if (res.data.errors) throw new Error(JSON.stringify(res.data.errors));
  return res.data.data;
}

// ─────────────────────────────────────
// Last Timestamp from raw_json
// ─────────────────────────────────────
async function getLastTs(eventType, tsField = "timestamp") {
  const [rows] = await db.query(
    `SELECT JSON_UNQUOTE(JSON_EXTRACT(raw_json, ?)) as last_ts
     FROM tbl_blockchain_raw_events
     WHERE event_type = ?
     ORDER BY id DESC
     LIMIT 1`,
    [`$.${tsField}`, eventType]
  );
  return rows.length > 0 && rows[0].last_ts ? rows[0].last_ts : 0;
}

// ─────────────────────────────────────
// Save Event → DB  (INSERT IGNORE relies on UNIQUE KEY (event_type, event_id))
// ─────────────────────────────────────
async function saveEvent(eventType, eventId, userAddress, rawJson) {
  try {
    const [result] = await db.query(
      `INSERT IGNORE INTO tbl_blockchain_raw_events
        (event_type, event_id, user_address, raw_json)
       VALUES (?, ?, ?, ?)`,
      [eventType, eventId, userAddress, JSON.stringify(rawJson)]
    );
    // affectedRows = 1 when a new row was inserted, 0 when ignored (already stored).
    return result.affectedRows === 1;
  } catch (err) {
    console.error(`❌ Save error [${eventType}]:`, err.message);
    return false;
  }
}

// ─────────────────────────────────────
// Entities to mirror from the subgraph.
//   name    : GraphQL plural query name
//   tsField : field used for incremental cursor (and orderBy)
//   types   : every event_type this entity can produce (for max-cursor lookup)
//   typeOf  : record → event_type string stored in DB
//   userOf  : record → user_address stored in DB
//   fields  : GraphQL selection set
// ─────────────────────────────────────
const ENTITIES = [
  {
    name: "deposits", tsField: "timestamp",
    types: ["DEPOSIT"], typeOf: () => "DEPOSIT",
    userOf: (r) => r.user?.id || "",
    fields: `id user { id userId } amount timestamp blockNumber txHash`,
  },
  {
    name: "redeems", tsField: "timestamp",
    types: ["REDEEM"], typeOf: () => "REDEEM",
    userOf: (r) => r.user?.id || "",
    fields: `id user { id userId } amount timestamp blockNumber txHash`,
  },
  {
    // LiquidityPool Buy/Sell — pool-level trade
    name: "trades", tsField: "timestamp",
    types: ["BUY", "SELL"], typeOf: (r) => r.type,
    userOf: (r) => r.user?.id || "",
    fields: `id type user { id userId } player { id symbol name } pickxIn tokenOut tokenIn pickxOut fee referral timestamp blockNumber txHash`,
  },
  {
    // PlayerToken BuyTokens/SellTokens — token-level trade
    name: "playerTrades", tsField: "timestamp",
    types: ["PLAYER_BUY", "PLAYER_SELL"], typeOf: (r) => `PLAYER_${r.type}`,
    userOf: (r) => r.user?.id || "",
    fields: `id type user { id userId } player { id symbol name } amount pickxOut source timestamp txHash`,
  },
  {
    name: "referralRewards", tsField: "timestamp",
    types: ["REFERRAL_REWARD"], typeOf: () => "REFERRAL_REWARD",
    userOf: (r) => r.referrer?.id || "",
    fields: `id trader { id } referrer { id } amount timestamp txHash`,
  },
  {
    name: "leaderboardRewards", tsField: "timestamp",
    types: ["LEADERBOARD_REWARD"], typeOf: () => "LEADERBOARD_REWARD",
    userOf: (r) => r.user?.id || "",
    fields: `id user { id } leaderboard { id } amount timestamp txHash`,
  },
  {
    name: "fanPointsDistributions", tsField: "timestamp",
    types: ["FANPOINTS_DISTRIBUTION"], typeOf: () => "FANPOINTS_DISTRIBUTION",
    userOf: (r) => r.user?.id || "",
    fields: `id user { id } amount defender midfielder forward goalkeeper timestamp txHash`,
  },
  {
    name: "fanPointsSpends", tsField: "timestamp",
    types: ["FANPOINTS_SPEND"], typeOf: () => "FANPOINTS_SPEND",
    userOf: (r) => r.user?.id || "",
    fields: `id user { id } role amount timestamp txHash`,
  },
  {
    name: "packPurchases", tsField: "timestamp",
    types: ["PACK_PURCHASE"], typeOf: () => "PACK_PURCHASE",
    userOf: (r) => r.user?.id || "",
    fields: `id user { id } packIds amount timestamp txHash`,
  },
  {
    name: "packOpens", tsField: "timestamp",
    types: ["PACK_OPEN"], typeOf: () => "PACK_OPEN",
    userOf: (r) => r.user?.id || "",
    fields: `id user { id } packId players timestamp txHash`,
  },
  {
    // User — id IS the account address; cursor on registeredAt
    name: "users", tsField: "registeredAt",
    types: ["REGISTER"], typeOf: () => "REGISTER",
    userOf: (r) => r.id || "",
    fields: `id userId referrer { id } registeredAt registeredTx`,
  },
  {
    name: "players", tsField: "createdAt",
    types: ["PLAYER_CREATED"], typeOf: () => "PLAYER_CREATED",
    userOf: () => "",
    fields: `id playerId name symbol basePrice maxMultiplier referenceShares ipoStart ipoEnd ipoCap createdAt`,
  },
  {
    name: "leaderboards", tsField: "createdAt",
    types: ["LEADERBOARD_CREATED"], typeOf: () => "LEADERBOARD_CREATED",
    userOf: () => "",
    fields: `id startTime endTime prizePool createdAt`,
  },
  {
    name: "pools", tsField: "createdAt",
    types: ["POOL_CREATED"], typeOf: () => "POOL_CREATED",
    userOf: () => "",
    fields: `id player { id } reserveToken reservePickx createdAt`,
  },
];

// ─────────────────────────────────────
// Generic incremental sync for one entity
// ─────────────────────────────────────
async function syncEntity(cfg) {
  // Cursor = newest timestamp already stored across every type this entity emits.
  const seen   = await Promise.all(cfg.types.map((t) => getLastTs(t, cfg.tsField)));
  const lastTs = Math.max(...seen.map(Number));

  const data = await querySubgraph(`{
    ${cfg.name}(
      first: 100
      orderBy: ${cfg.tsField}
      orderDirection: asc
      where: { ${cfg.tsField}_gte: "${lastTs}" }
    ) {
      ${cfg.fields}
    }
  }`);

  const rows = data[cfg.name] || [];
  if (rows.length === 0) return;

  let inserted = 0;
  for (const r of rows) {
    if (await saveEvent(cfg.typeOf(r), r.id, cfg.userOf(r), r)) inserted++;
  }

  // Only announce genuinely new rows; the boundary row is re-fetched by `_gte` but ignored.
  if (inserted > 0) console.log(`✅ ${cfg.name}: ${inserted}`);
}

// ─────────────────────────────────────
// Main Sync
// ─────────────────────────────────────
async function syncAll() {
  try {
    console.log(`\n🔄 Syncing... ${new Date().toLocaleTimeString()}`);
    for (const cfg of ENTITIES) {
      try {
        await syncEntity(cfg);
      } catch (err) {
        console.error(`❌ Sync error [${cfg.name}]:`, err.message);
      }
    }
  } catch (err) {
    console.error("❌ Sync failed:", err.message);
  }
}

// Start
syncAll();
setInterval(syncAll, POLL_MS);
