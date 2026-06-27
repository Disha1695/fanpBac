import { getQueryData_football } from "../config/db.js";
import {
  getPagination,
  buildPagination,
  rangeToInterval,
  latestPriceSubquery,
  priceAtIntervalSubquery,
} from "../helper/queryHelpers.js";

// Common SELECT fragment that computes the market metrics for a player row.
// Expects the players table aliased as `cp`.
function marketSelect() {
  return `
    cp.playerId,
    cp.player_name,
    cp.player_symbol,
    cp.jersey_number,
    COALESCE(cp.jersey_number, cp.player_symbol) AS jerseyNo,
    cp.basePrice,
    cp.referenceShares,
    cp.contract_address,
    cp.createdAt,
    (SELECT mp.player_seasonal_role FROM tbl_match_players mp
       WHERE mp.player_key = cp.playerId ORDER BY mp.id DESC LIMIT 1) AS role,
    ${latestPriceSubquery("cp.playerId")} AS currentPrice,
    ${priceAtIntervalSubquery("cp.playerId", "INTERVAL 1 DAY")} AS price24hAgo,
    COALESCE((SELECT SUM(t.tokenAmount) FROM tbl_player_trades t
       WHERE t.playerId = cp.playerId AND t.createdAt >= (NOW() - INTERVAL 1 DAY)), 0) AS volume24h,
    (SELECT COUNT(*) FROM tbl_player_trades t WHERE t.playerId = cp.playerId) AS tradeCount`;
}

function decorate(row) {
  const currentPrice = Number(row.currentPrice ?? row.basePrice ?? 0);
  const prev = Number(row.price24hAgo ?? 0);
  const priceChange24hPct = prev ? Number((((currentPrice - prev) / prev) * 100).toFixed(2)) : 0;
  const marketCap = currentPrice * Number(row.referenceShares || 0);
  return {
    playerId: row.playerId,
    player_name: row.player_name,
    player_symbol: row.player_symbol,
    jerseyNo: row.jerseyNo,
    role: row.role || null,
    price: currentPrice,
    priceChange24hPct,
    marketCap,
    volume24h: Number(row.volume24h || 0),
    tradeCount: Number(row.tradeCount || 0),
    contract_address: row.contract_address,
  };
}

// ---------------------------------------------------------------------------
// 6) getMarketStats — filter: all | pending | gainers | losers | new
//    Returns jersey no., role, price, 24H % change, market cap (+ volume)
// ---------------------------------------------------------------------------
export const getMarketStats = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req);
    const filter = String(req.query.filter || "all").toLowerCase();

    const where = ["1=1"];
    const having = [];
    let orderBy = "marketCap DESC";

    switch (filter) {
      case "gainers":
        having.push("priceChange24hPct > 0");
        orderBy = "priceChange24hPct DESC";
        break;
      case "losers":
        having.push("priceChange24hPct < 0");
        orderBy = "priceChange24hPct ASC";
        break;
      case "new":
        where.push("cp.createdAt >= (NOW() - INTERVAL 7 DAY)");
        orderBy = "cp.createdAt DESC";
        break;
      case "pending":
        // not yet trading: no trades recorded
        where.push("NOT EXISTS (SELECT 1 FROM tbl_player_trades t WHERE t.playerId = cp.playerId)");
        orderBy = "cp.createdAt DESC";
        break;
      case "all":
      default:
        break;
    }

    const whereSql = `WHERE ${where.join(" AND ")}`;
    // computed columns for HAVING
    const computed = `
      ${latestPriceSubquery("cp.playerId")} AS currentPrice,
      ${priceAtIntervalSubquery("cp.playerId", "INTERVAL 1 DAY")} AS price24hAgo`;

    const havingSql = having.length
      ? `HAVING ${having
          .join(" AND ")
          .replace(
            /priceChange24hPct/g,
            "(CASE WHEN price24hAgo > 0 THEN ((currentPrice - price24hAgo)/price24hAgo)*100 ELSE 0 END)"
          )}`
      : "";
    const orderSql = orderBy
      .replace(
        /priceChange24hPct/g,
        "(CASE WHEN price24hAgo > 0 THEN ((currentPrice - price24hAgo)/price24hAgo)*100 ELSE 0 END)"
      )
      .replace(/marketCap/g, "(currentPrice * cp.referenceShares)");

    // count must respect HAVING (gainers/losers) -> wrap in a derived table
    const countRows = await getQueryData_football(
      `SELECT COUNT(*) AS total FROM (
         SELECT cp.playerId, ${computed}
         FROM tbl_contract_players cp
         ${whereSql}
         ${havingSql}
       ) AS c`
    );
    const total = countRows[0]?.total || 0;

    const rows = await getQueryData_football(
      `SELECT ${marketSelect()}, ${computed}
       FROM tbl_contract_players cp
       ${whereSql}
       ${havingSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    return res.json({
      success: true,
      filter,
      data: rows.map(decorate),
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getMarketStats error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 7) getPlayers — full players market with rich filtering & sorting
//    Filters: search, team, role, minPrice, maxPrice, minMarketCap,
//             maxMarketCap. Sort: marketCap | price | change24h | volume.
// ---------------------------------------------------------------------------
export const getPlayers = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req);
    const {
      search,
      team,
      role,
      minPrice,
      maxPrice,
      minMarketCap,
      maxMarketCap,
      matchId,
      sortBy = "marketCap",
      order = "desc",
    } = req.query;

    const where = ["1=1"];
    const params = [];

    if (search) {
      where.push("(cp.player_name LIKE ? OR cp.player_symbol LIKE ? OR cp.jersey_number = ?)");
      params.push(`%${search}%`, `%${search}%`, parseInt(search, 10) || -1);
    }
    if (matchId) {
      where.push(
        "EXISTS (SELECT 1 FROM tbl_match_players mp WHERE mp.player_key = cp.playerId AND mp.match_key = ?)"
      );
      params.push(matchId);
    }
    if (team) {
      where.push(
        "EXISTS (SELECT 1 FROM tbl_match_players mp WHERE mp.player_key = cp.playerId AND (mp.team_id LIKE ? OR mp.player_team_key LIKE ?))"
      );
      params.push(`%${team}%`, `%${team}%`);
    }
    if (role) {
      where.push(
        "EXISTS (SELECT 1 FROM tbl_match_players mp WHERE mp.player_key = cp.playerId AND mp.player_seasonal_role LIKE ?)"
      );
      params.push(`%${role}%`);
    }

    const whereSql = `WHERE ${where.join(" AND ")}`;
    const computed = `
      ${latestPriceSubquery("cp.playerId")} AS currentPrice,
      ${priceAtIntervalSubquery("cp.playerId", "INTERVAL 1 DAY")} AS price24hAgo`;

    // price / market cap range filters use the computed currentPrice
    const having = [];
    if (minPrice) having.push(`currentPrice >= ${Number(minPrice)}`);
    if (maxPrice) having.push(`currentPrice <= ${Number(maxPrice)}`);
    if (minMarketCap) having.push(`(currentPrice * cp.referenceShares) >= ${Number(minMarketCap)}`);
    if (maxMarketCap) having.push(`(currentPrice * cp.referenceShares) <= ${Number(maxMarketCap)}`);
    const havingSql = having.length ? `HAVING ${having.join(" AND ")}` : "";

    const sortMap = {
      marketcap: "(currentPrice * cp.referenceShares)",
      price: "currentPrice",
      volume: "volume24h",
      change24h:
        "(CASE WHEN price24hAgo > 0 THEN ((currentPrice - price24hAgo)/price24hAgo)*100 ELSE 0 END)",
    };
    const sortCol = sortMap[String(sortBy).toLowerCase()] || sortMap.marketcap;
    const dir = String(order).toLowerCase() === "asc" ? "ASC" : "DESC";

    // count must respect HAVING (price / market-cap range) -> wrap in a derived table
    const countRows = await getQueryData_football(
      `SELECT COUNT(*) AS total FROM (
         SELECT cp.playerId, ${computed}
         FROM tbl_contract_players cp
         ${whereSql}
         ${havingSql}
       ) AS c`,
      params
    );
    const total = countRows[0]?.total || 0;

    const rows = await getQueryData_football(
      `SELECT ${marketSelect()}, ${computed}
       FROM tbl_contract_players cp
       ${whereSql}
       ${havingSql}
       ORDER BY ${sortCol} ${dir}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return res.json({
      success: true,
      data: rows.map(decorate),
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getPlayers error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 10) getMarketAnalytics — filter 24H/7D/30D/90D
//     Returns total market cap, volume, traders, sentiment + price series.
// ---------------------------------------------------------------------------
export const getMarketAnalytics = async (req, res) => {
  try {
    const { sqlInterval, label } = rangeToInterval(req.query.range || "24H");
    const dateFilter = sqlInterval ? `AND createdAt >= (NOW() - ${sqlInterval})` : "";

    // total market cap = sum over players of latestPrice * referenceShares
    const [cap] = await getQueryData_football(
      `SELECT COALESCE(SUM(
         COALESCE((SELECT price FROM tbl_player_trades t WHERE t.playerId = cp.playerId ORDER BY t.id DESC LIMIT 1), cp.basePrice)
         * cp.referenceShares), 0) AS totalMarketCap
       FROM tbl_contract_players cp`
    );

    const [agg] = await getQueryData_football(
      `SELECT
         COALESCE(SUM(tokenAmount), 0) AS volume,
         COUNT(DISTINCT userId)        AS traders,
         COUNT(*)                      AS trades
       FROM tbl_player_trades
       WHERE 1=1 ${dateFilter}`
    );

    // sentiment: gainers vs losers vs neutral over the window
    const sentimentRows = await getQueryData_football(
      `SELECT
         SUM(CASE WHEN cur > prev THEN 1 ELSE 0 END) AS bullish,
         SUM(CASE WHEN cur < prev THEN 1 ELSE 0 END) AS bearish,
         SUM(CASE WHEN cur = prev THEN 1 ELSE 0 END) AS neutral,
         COUNT(*) AS totalPlayers
       FROM (
         SELECT
           COALESCE((SELECT price FROM tbl_player_trades t WHERE t.playerId = cp.playerId ORDER BY t.id DESC LIMIT 1), cp.basePrice) AS cur,
           ${priceAtIntervalSubquery("cp.playerId", sqlInterval)} AS prev
         FROM tbl_contract_players cp
       ) s
       WHERE prev IS NOT NULL`
    );
    const s = sentimentRows[0] || {};
    const totalP = Number(s.totalPlayers || 0) || 1;
    const sentiment = {
      bullishPct: Number((((s.bullish || 0) / totalP) * 100).toFixed(0)),
      bearishPct: Number((((s.bearish || 0) / totalP) * 100).toFixed(0)),
      neutralPct: Number((((s.neutral || 0) / totalP) * 100).toFixed(0)),
    };

    // simple price/volume series bucketed by hour (24H) or day (longer)
    const bucket =
      label === "24H" || label === "1H"
        ? "DATE_FORMAT(createdAt, '%Y-%m-%d %H:00:00')"
        : "DATE(createdAt)";
    const series = await getQueryData_football(
      `SELECT ${bucket} AS time, SUM(tokenAmount) AS volume, AVG(price) AS avgPrice
       FROM tbl_player_trades
       WHERE 1=1 ${dateFilter}
       GROUP BY ${bucket}
       ORDER BY time ASC`
    );

    return res.json({
      success: true,
      range: label,
      data: {
        totalMarketCap: Number(cap?.totalMarketCap || 0),
        volume: Number(agg?.volume || 0),
        traders: Number(agg?.traders || 0),
        trades: Number(agg?.trades || 0),
        sentiment,
        series,
      },
    });
  } catch (err) {
    console.error("getMarketAnalytics error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
