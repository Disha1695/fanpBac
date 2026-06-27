require("dotenv").config();

const URL = process.argv[2] || process.env.SUBGRAPH_URL;
const API_KEY = process.env.GRAPH_API_KEY;
const POLL_MS = parseInt(process.env.POLL_MS || "5000", 10);

if (!URL) {
  console.error(
    "Provide the subgraph query URL:\n  node scripts/poll.js <SUBGRAPH_URL>",
  );
  process.exit(1);
}

if (!API_KEY) {
  console.error("GRAPH_API_KEY missing in .env");
  process.exit(1);
}

const QUERY = `{
  protocol(id: "fanpick") {
    totalUsers
    totalDeposited
    totalRedeemed
    totalPlayers
    totalLeaderboards
    totalTrades
  }
  deposits(first: 5, orderBy: timestamp, orderDirection: desc) {
    user { id }
    amount
    timestamp
  }
  trades(first: 5, orderBy: timestamp, orderDirection: desc) {
    type
    user { id }
    player { symbol }
    tokenOut
    tokenIn
    timestamp
  }
  _meta {
    block { number }
    hasIndexingErrors
  }
}`;

// ─────────────────────────────────────
// Helpers
// ─────────────────────────────────────

// Wei → Human readable (18 decimals)
function fromWei(wei) {
  if (!wei) return "0";
  const val = Number(BigInt(wei)) / 1e18;
  return val.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

// Timestamp → Date string
function toDate(ts) {
  if (!ts) return "-";
  return new Date(Number(ts) * 1000).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

// Address short karo
function short(addr) {
  if (!addr) return "-";
  return addr.slice(0, 6) + "..." + addr.slice(-4);
}

// ─────────────────────────────────────
// Poll
// ─────────────────────────────────────

async function poll() {
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({ query: QUERY }),
    });

    const json = await res.json();

    if (json.errors) {
      console.error("GraphQL errors:", JSON.stringify(json.errors, null, 2));
      return;
    }

    const meta = json.data._meta;
    const p = json.data.protocol;
    const deposits = json.data.deposits || [];
    const trades = json.data.trades || [];

    console.clear();

    // ─── Header ───
    console.log("═══════════════════════════════════════════════════");
    console.log("  🏏  FanPick Subgraph — Live Monitor");
    console.log("═══════════════════════════════════════════════════");

    // ─── Sync Status ───
    console.log(`\n⛓  Block     : ${meta.block.number.toLocaleString()}`);
    console.log(
      `⚠️  Errors    : ${meta.hasIndexingErrors ? "❌ YES" : "✅ None"}`,
    );

    // ─── Protocol Stats ───
    if (p) {
      console.log("\n───────────────── 📊 Protocol Stats ─────────────────");
      console.log(`  Users        : ${p.totalUsers}`);
      console.log(`  Players      : ${p.totalPlayers}`);
      console.log(`  Leaderboards : ${p.totalLeaderboards}`);
      console.log(`  Total Trades : ${p.totalTrades}`);
      console.log(`  Deposited    : ${fromWei(p.totalDeposited)} USDT`);
      console.log(`  Redeemed     : ${fromWei(p.totalRedeemed)} USDT`);
    } else {
      console.log("\n  ⚠️  Protocol entity not found");
    }

    // ─── Latest Deposits ───
    console.log("\n───────────────── 💵 Latest Deposits ────────────────");
    if (deposits.length === 0) {
      console.log("  No deposits yet");
    } else {
      console.log("  User              Amount (USDT)   Time");
      console.log("  ─────────────────────────────────────────────────");
      for (const d of deposits) {
        const user = short(d.user?.id);
        const amount = fromWei(d.amount).padEnd(15);
        const time = toDate(d.timestamp);
        console.log(`  ${user.padEnd(14)} ${amount}  ${time}`);
      }
    }

    // ─── Latest Trades ───
    console.log("\n───────────────── 🔁 Latest Trades ──────────────────");
    if (trades.length === 0) {
      console.log("  No trades yet");
    } else {
      console.log("  Type   Player   User              Amount (tokens)");
      console.log("  ─────────────────────────────────────────────────");
      for (const t of trades) {
        const type = t.type === "BUY" ? "🟢 BUY " : "🔴 SELL";
        const player = (t.player?.symbol || "???").padEnd(8);
        const user = short(t.user?.id).padEnd(14);
        const amount =
          t.type === "BUY"
            ? fromWei(t.tokenOut) + " tokens"
            : fromWei(t.tokenIn) + " tokens";
        console.log(`  ${type}  ${player} ${user}  ${amount}`);
      }
    }

    // ─── Footer ───
    console.log("\n═══════════════════════════════════════════════════");
    console.log(`  🔄  Polling every ${POLL_MS / 1000}s — Ctrl+C to stop`);
    console.log(`  🕐  Last updated: ${new Date().toLocaleTimeString()}`);
    console.log("═══════════════════════════════════════════════════");
  } catch (err) {
    console.error("Poll failed:", err.message);
  }
}

poll();
setInterval(poll, POLL_MS);
