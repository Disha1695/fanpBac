// src/services/chainSyncService.js
//
// Pulls indexed blockchain data from the deployed subgraph and stores it into the
// existing MySQL tables (fanpick_football). No new tables, no ALTER, no schema changes.
//
//   Player        -> tbl_contract_players
//   Leaderboard   -> tbl_leaderboards
//   Trade (Buy/Sell) -> tbl_player_trades
//   PackPurchase  -> tbl_pack_purchases   (one row per packId)
//   PackOpen      -> tbl_pack_purchases   (UPDATE isOpened)
//   Deposit/Redeem/ReferralReward/LeaderboardReward -> tbl_wallet_transactions
//
// userId is stored as the raw on-chain wallet (no resolution).
// Idempotency: each insert is guarded by a txHash existence check (no UNIQUE keys added).
//
// Requires env: SUBGRAPH_URL = https://api.studio.thegraph.com/query/<id>/fanpick-backend/<version>

import "dotenv/config";
import { mainDb } from "../config/db.js";

const SUBGRAPH_URL = process.env.SUBGRAPH_URL;
const PAGE = 1000;

// On-chain token addresses (for the wallet_transactions.token column).
const TOKENS = {
  USDT:      "0xBeFDcbea567ba10f9bC39D74A73a1753b4D731F6",
  PICKX:     "0x1aa187CA31c80684D6de90A320FB89BDBC1AEC0b",
  FANPOINTS: "0xAb4e8acc61789d7094Eed0C6Fa167Ab1B2574b77",
};

// In-memory cursors (seeded from the DB on startup so restarts don't rescan).
const cursor = {
  players: 0, leaderboards: 0, trades: 0, packs: 0, packOpens: 0,
  deposits: 0, redeems: 0, referrals: 0, lbRewards: 0,
};

// ───────────────────────── helpers ─────────────────────────

async function gql(query, variables) {
  if (!SUBGRAPH_URL) throw new Error("SUBGRAPH_URL is not set in .env");
  const res = await fetch(SUBGRAPH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error("Subgraph error: " + JSON.stringify(json.errors));
  return json.data;
}

const TEN18 = 10n ** 18n;

/** wei (string) -> whole-token integer string (for bigint columns). */
function toWholeTokens(weiStr) {
  return (BigInt(weiStr) / TEN18).toString();
}

/** wei (string) -> decimal string with `dp` places (for decimal/double columns). */
function toDecimal(weiStr, dp = 8) {
  const v = BigInt(weiStr);
  const whole = v / TEN18;
  const frac = (v % TEN18).toString().padStart(18, "0").slice(0, dp);
  return `${whole.toString()}.${frac}`;
}

/** unix seconds (string|number) -> 'YYYY-MM-DD HH:MM:SS' UTC. */
function toMysqlDate(tsSec) {
  return new Date(Number(tsSec) * 1000).toISOString().slice(0, 19).replace("T", " ");
}

async function rowExists(sql, params) {
  const [[row]] = await mainDb.execute(sql, params);
  return !!row;
}

/** Seed a cursor from MAX(createdAt) of a table (returns unix seconds). */
async function maxCreatedAt(table) {
  try {
    const [[row]] = await mainDb.execute(`SELECT UNIX_TIMESTAMP(MAX(createdAt)) AS ts FROM ${table}`);
    return row && row.ts ? Number(row.ts) : 0;
  } catch {
    return 0;
  }
}

export async function initCursors() {
  cursor.players      = await maxCreatedAt("tbl_contract_players");
  cursor.leaderboards = await maxCreatedAt("tbl_leaderboards");
  cursor.trades       = await maxCreatedAt("tbl_player_trades");
  cursor.packs        = await maxCreatedAt("tbl_pack_purchases");
  cursor.deposits     = await maxCreatedAt("tbl_wallet_transactions");
  cursor.redeems      = cursor.deposits;
  cursor.referrals    = cursor.deposits;
  cursor.lbRewards    = cursor.deposits;
  // packOpens has no own timestamp column; reuse packs cursor.
  cursor.packOpens    = cursor.packs;
}

// ───────────────────────── sync: players ─────────────────────────

async function syncPlayers() {
  const q = `query($ts: BigInt!){ players(first:${PAGE}, orderBy: createdAt, orderDirection: asc, where:{ createdAt_gte: $ts }){
    id playerId name symbol basePrice maxMultiplier referenceShares ipoStart ipoEnd ipoCap createdAt } }`;
  const { players } = await gql(q, { ts: String(cursor.players) });
  let n = 0;
  for (const p of players) {
    cursor.players = Math.max(cursor.players, Number(p.createdAt));
    if (await rowExists("SELECT id FROM tbl_contract_players WHERE playerId = ? LIMIT 1", [p.playerId])) continue;
    await mainDb.execute(
      `INSERT INTO tbl_contract_players
        (playerId, player_name, player_symbol, basePrice, maxMultiplier, referenceShares, ipoStart, ipoEnd, ipoCap_, contract_address, createdAt)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        p.playerId, p.name, p.symbol,
        toDecimal(p.basePrice, 8), Number(p.maxMultiplier), toWholeTokens(p.referenceShares),
        String(p.ipoStart), String(p.ipoEnd), toWholeTokens(p.ipoCap),
        p.id, toMysqlDate(p.createdAt),
      ],
    );
    n++;
  }
  return n;
}

// ───────────────────────── sync: leaderboards ─────────────────────────

async function syncLeaderboards() {
  const q = `query($ts: BigInt!){ leaderboards(first:${PAGE}, orderBy: createdAt, orderDirection: asc, where:{ createdAt_gte: $ts }){
    id startTime endTime prizePool createdAt } }`;
  const { leaderboards } = await gql(q, { ts: String(cursor.leaderboards) });
  let n = 0;
  for (const lb of leaderboards) {
    cursor.leaderboards = Math.max(cursor.leaderboards, Number(lb.createdAt));
    if (await rowExists("SELECT id FROM tbl_leaderboards WHERE contract_address = ? LIMIT 1", [lb.id])) continue;
    await mainDb.execute(
      `INSERT INTO tbl_leaderboards (startTime, endTime, prizePool, contract_address, createdAt)
       VALUES (?,?,?,?,?)`,
      [String(lb.startTime), String(lb.endTime), toDecimal(lb.prizePool, 8), lb.id, toMysqlDate(lb.createdAt)],
    );
    n++;
  }
  return n;
}

// ───────────────────────── sync: trades ─────────────────────────

async function syncTrades() {
  const q = `query($ts: BigInt!){ trades(first:${PAGE}, orderBy: timestamp, orderDirection: asc, where:{ timestamp_gte: $ts }){
    id type user{ id } player{ playerId } pickxIn tokenOut tokenIn pickxOut timestamp txHash } }`;
  const { trades } = await gql(q, { ts: String(cursor.trades) });
  let n = 0;
  for (const t of trades) {
    cursor.trades = Math.max(cursor.trades, Number(t.timestamp));
    const playerId = t.player ? t.player.playerId : "0";
    if (await rowExists(
      "SELECT id FROM tbl_player_trades WHERE txHash = ? AND playerId = ? AND type = ? LIMIT 1",
      [t.txHash, playerId, t.type],
    )) continue;
    const tokenAmount = toWholeTokens(t.type === "BUY" ? t.tokenOut : t.tokenIn);
    const price       = toDecimal(t.type === "BUY" ? t.pickxIn : t.pickxOut, 8);
    await mainDb.execute(
      `INSERT INTO tbl_player_trades (userId, playerId, tokenAmount, price, type, txHash, createdAt)
       VALUES (?,?,?,?,?,?,?)`,
      [t.user.id, playerId, tokenAmount, price, t.type, t.txHash, toMysqlDate(t.timestamp)],
    );
    n++;
  }
  return n;
}

// ───────────────────────── sync: packs ─────────────────────────

async function syncPacks() {
  const q = `query($ts: BigInt!){ packPurchases(first:${PAGE}, orderBy: timestamp, orderDirection: asc, where:{ timestamp_gte: $ts }){
    id user{ id } packIds amount timestamp txHash } }`;
  const { packPurchases } = await gql(q, { ts: String(cursor.packs) });
  let n = 0;
  for (const p of packPurchases) {
    cursor.packs = Math.max(cursor.packs, Number(p.timestamp));
    const ids = p.packIds || [];
    if (ids.length === 0) continue;
    const pricePerPack = toDecimal((BigInt(p.amount) / BigInt(ids.length)).toString(), 8);
    for (const packId of ids) {
      if (await rowExists(
        "SELECT id FROM tbl_pack_purchases WHERE txHash = ? AND pack_id = ? LIMIT 1",
        [p.txHash, packId],
      )) continue;
      await mainDb.execute(
        `INSERT INTO tbl_pack_purchases (userId, pack_id, price, quantity, txHash, isOpened, createdAt)
         VALUES (?,?,?,?,?,0,?)`,
        [p.user.id, packId, pricePerPack, 1, p.txHash, toMysqlDate(p.timestamp)],
      );
      n++;
    }
  }
  return n;
}

async function syncPackOpens() {
  const q = `query($ts: BigInt!){ packOpens(first:${PAGE}, orderBy: timestamp, orderDirection: asc, where:{ timestamp_gte: $ts }){
    id user{ id } packId timestamp txHash } }`;
  const { packOpens } = await gql(q, { ts: String(cursor.packOpens) });
  let n = 0;
  for (const o of packOpens) {
    cursor.packOpens = Math.max(cursor.packOpens, Number(o.timestamp));
    const [res] = await mainDb.execute(
      `UPDATE tbl_pack_purchases SET isOpened = 1, openedAt = ?
       WHERE pack_id = ? AND userId = ? AND isOpened = 0`,
      [toMysqlDate(o.timestamp), o.packId, o.user.id],
    );
    if (res.affectedRows) n += res.affectedRows;
  }
  return n;
}

// ───────────────────────── sync: wallet transactions ─────────────────────────

async function insertWalletTx({ userId, type, amount, token, txHash, fromAddress, toAddress, ts }) {
  if (await rowExists(
    "SELECT id FROM tbl_wallet_transactions WHERE txHash = ? AND type = ? AND userId = ? LIMIT 1",
    [txHash, type, userId],
  )) return 0;
  await mainDb.execute(
    `INSERT INTO tbl_wallet_transactions (userId, type, amount, token, toAddress, fromAddress, txHash, status, createdAt)
     VALUES (?,?,?,?,?,?,?, 'completed', ?)`,
    [userId, type, amount, token, toAddress || null, fromAddress || null, txHash, toMysqlDate(ts)],
  );
  return 1;
}

async function syncDeposits() {
  const q = `query($ts: BigInt!){ deposits(first:${PAGE}, orderBy: timestamp, orderDirection: asc, where:{ timestamp_gte: $ts }){
    id user{ id } amount timestamp txHash } }`;
  const { deposits } = await gql(q, { ts: String(cursor.deposits) });
  let n = 0;
  for (const d of deposits) {
    cursor.deposits = Math.max(cursor.deposits, Number(d.timestamp));
    n += await insertWalletTx({ userId: d.user.id, type: "DEPOSIT", amount: toDecimal(d.amount, 8), token: TOKENS.USDT, txHash: d.txHash, ts: d.timestamp });
  }
  return n;
}

async function syncRedeems() {
  const q = `query($ts: BigInt!){ redeems(first:${PAGE}, orderBy: timestamp, orderDirection: asc, where:{ timestamp_gte: $ts }){
    id user{ id } amount timestamp txHash } }`;
  const { redeems } = await gql(q, { ts: String(cursor.redeems) });
  let n = 0;
  for (const r of redeems) {
    cursor.redeems = Math.max(cursor.redeems, Number(r.timestamp));
    n += await insertWalletTx({ userId: r.user.id, type: "REDEEM", amount: toDecimal(r.amount, 8), token: TOKENS.USDT, txHash: r.txHash, ts: r.timestamp });
  }
  return n;
}

async function syncReferralRewards() {
  const q = `query($ts: BigInt!){ referralRewards(first:${PAGE}, orderBy: timestamp, orderDirection: asc, where:{ timestamp_gte: $ts }){
    id trader{ id } referrer{ id } amount timestamp txHash } }`;
  const { referralRewards } = await gql(q, { ts: String(cursor.referrals) });
  let n = 0;
  for (const r of referralRewards) {
    cursor.referrals = Math.max(cursor.referrals, Number(r.timestamp));
    n += await insertWalletTx({
      userId: r.referrer.id, type: "REFERRAL", amount: toDecimal(r.amount, 8), token: TOKENS.PICKX,
      fromAddress: r.trader.id, toAddress: r.referrer.id, txHash: r.txHash, ts: r.timestamp,
    });
  }
  return n;
}

async function syncLeaderboardRewards() {
  const q = `query($ts: BigInt!){ leaderboardRewards(first:${PAGE}, orderBy: timestamp, orderDirection: asc, where:{ timestamp_gte: $ts }){
    id user{ id } leaderboard{ id } amount timestamp txHash } }`;
  const { leaderboardRewards } = await gql(q, { ts: String(cursor.lbRewards) });
  let n = 0;
  for (const r of leaderboardRewards) {
    cursor.lbRewards = Math.max(cursor.lbRewards, Number(r.timestamp));
    n += await insertWalletTx({
      userId: r.user.id, type: "REWARD", amount: toDecimal(r.amount, 8), token: TOKENS.FANPOINTS,
      fromAddress: r.leaderboard.id, toAddress: r.user.id, txHash: r.txHash, ts: r.timestamp,
    });
  }
  return n;
}

// ───────────────────────── orchestrator ─────────────────────────

export async function runSyncOnce() {
  const r = {
    players:      await syncPlayers(),
    leaderboards: await syncLeaderboards(),
    trades:       await syncTrades(),
    packs:        await syncPacks(),
    packOpens:    await syncPackOpens(),
    deposits:     await syncDeposits(),
    redeems:      await syncRedeems(),
    referrals:    await syncReferralRewards(),
    lbRewards:    await syncLeaderboardRewards(),
  };
  return r;
}
