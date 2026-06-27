// Shared helpers for the read APIs: pagination, time-range filters and the
// common "current price / market cap" SQL building blocks used across the
// market, portfolio and home controllers.

/** Parse ?page & ?limit query params into { page, limit, offset }. */
export function getPagination(req, defaultLimit = 20, maxLimit = 100) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(req.query.limit, 10) || defaultLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

export function buildPagination(page, limit, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

/**
 * Map a UI time range token to a MySQL INTERVAL expression.
 * Supports: 1H, 24H, 7D, 30D, 90D, 1Y, ALL  (case-insensitive)
 * Returns { sqlInterval: "INTERVAL 1 DAY" | null, label }.
 * `null` interval means "all time" (no date filter).
 */
export function rangeToInterval(rangeRaw) {
  const range = String(rangeRaw || "24H").toUpperCase();
  const map = {
    "1H": "INTERVAL 1 HOUR",
    "24H": "INTERVAL 1 DAY",
    "7D": "INTERVAL 7 DAY",
    "30D": "INTERVAL 30 DAY",
    "90D": "INTERVAL 90 DAY",
    "1Y": "INTERVAL 1 YEAR",
    ALL: null,
  };
  const sqlInterval = range in map ? map[range] : "INTERVAL 1 DAY";
  return { sqlInterval, label: range in map ? range : "24H" };
}

/**
 * Returns a SQL scalar subquery that yields the latest traded price for a
 * player, falling back to its basePrice. `playerCol` is the column holding the
 * playerId in the outer query (e.g. "cp.playerId").
 */
export function latestPriceSubquery(playerCol) {
  return `
    COALESCE(
      (SELECT t.price FROM tbl_player_trades t
        WHERE t.playerId = ${playerCol}
        ORDER BY t.id DESC LIMIT 1),
      cp.basePrice
    )`;
}

/** Latest price as of N ago, used for % change. */
export function priceAtIntervalSubquery(playerCol, sqlInterval) {
  if (!sqlInterval) {
    // ALL time: compare against the first ever trade
    return `
      (SELECT t.price FROM tbl_player_trades t
        WHERE t.playerId = ${playerCol}
        ORDER BY t.id ASC LIMIT 1)`;
  }
  return `
    (SELECT t.price FROM tbl_player_trades t
      WHERE t.playerId = ${playerCol}
        AND t.createdAt <= (NOW() - ${sqlInterval})
      ORDER BY t.id DESC LIMIT 1)`;
}

/** % change between two numbers, safe against divide-by-zero. */
export function pctChange(current, previous) {
  const c = Number(current) || 0;
  const p = Number(previous) || 0;
  if (!p) return 0;
  return Number((((c - p) / p) * 100).toFixed(2));
}
