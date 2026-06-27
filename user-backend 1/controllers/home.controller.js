import { getQueryData_football } from "../config/db.js";
import {
  getPagination,
  buildPagination,
  rangeToInterval,
  latestPriceSubquery,
  priceAtIntervalSubquery,
} from "../helper/queryHelpers.js";

// ---------------------------------------------------------------------------
// 1) getScheduleMatches  — grouped by date, filter by Status
//    Returns: Match_key, Season_name, Start_date_iso, Status,
//             Teams_a_name, Teams_b_name, Team_a_image_key, Team_b_image_key
// ---------------------------------------------------------------------------
export const getScheduleMatches = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req);

    // UI filter tokens -> values present in tbl_schedule_matches.Status
    const statusMap = {
      notstarted: ["notstarted", "nonstarted", "not_started"],
      nonstarted: ["notstarted", "nonstarted", "not_started"],
      live: ["live", "inprogress", "in_progress"],
      completed: ["completed", "complated", "complete"],
      complated: ["completed", "complated", "complete"],
    };

    let statuses = [];
    if (req.query.Status) {
      String(req.query.Status)
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .forEach((s) => {
          if (statusMap[s]) statuses.push(...statusMap[s]);
        });
    }
    statuses = [...new Set(statuses)];

    const where = ["sm.is_visible = 1"];
    const params = [];
    if (statuses.length) {
      where.push(`LOWER(sm.Status) IN (${statuses.map(() => "?").join(",")})`);
      params.push(...statuses);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const countRows = await getQueryData_football(
      `SELECT COUNT(*) AS total FROM tbl_schedule_matches sm ${whereSql}`,
      params
    );
    const total = countRows[0]?.total || 0;

    const rows = await getQueryData_football(
      `SELECT
         sm.Match_key as mkey,
         sm.Season_name as sname,
         sm.Start_date_iso as startDate,
         sm.Status as status,
         sm.Teams_a_name as aName,
         sm.Teams_b_name as bName,
         sm.Team_a_image_key as aImage,
         sm.Team_b_image_key as bImage
       FROM tbl_schedule_matches sm
       ${whereSql}
       ORDER BY sm.Start_date_iso ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    // group by calendar date (YYYY-MM-DD) of the match start date
    const grouped = {};
    for (const r of rows) {
      const dateKey = (r.startDate || "").slice(0, 10) || "unknown";
      (grouped[dateKey] ||= []).push(r);
    }
    const data = Object.entries(grouped).map(([date, matches]) => ({ date, matches }));

    return res.json({
      success: true,
      data,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getScheduleMatches error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 2) getWeeklyLeaderboard — leaderboards + players whose match falls inside the
//    leaderboard time window, including the player's role.
// ---------------------------------------------------------------------------
export const getWeeklyLeaderboard = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req, 10);

    const countRows = await getQueryData_football(
      `SELECT COUNT(*) AS total FROM tbl_leaderboards`
    );
    const total = countRows[0]?.total || 0;

    const boards = await getQueryData_football(
      `SELECT * FROM tbl_leaderboards ORDER BY id DESC LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const toBound = (v) => {
      const s = String(v ?? "").trim();
      if (/^\d{9,13}$/.test(s)) {
        const ms = s.length <= 10 ? Number(s) * 1000 : Number(s);
        return new Date(ms).toISOString();
      }
      return s;
    };

    const data = [];
    for (const board of boards) {
      const startBound = toBound(board.startTime);
      const endBound = toBound(board.endTime);
      const players = await getQueryData_football(
        `SELECT
           mp.player_key,
           mp.player_name,
           mp.players_fullname,
           mp.player_seasonal_role AS role,
           mp.match_key,
           mp.match_points,
           cp.player_symbol,
           cp.jersey_number,
           sm.Start_date_iso
         FROM tbl_match_players mp
         INNER JOIN tbl_schedule_matches sm ON sm.Match_key = mp.match_key
         LEFT JOIN tbl_contract_players cp ON cp.playerId = mp.player_key
         WHERE sm.Start_date_iso BETWEEN ? AND ?
         GROUP BY mp.player_key, mp.player_name, mp.players_fullname, mp.player_seasonal_role,
                  mp.match_key, mp.match_points, cp.player_symbol, cp.jersey_number, sm.Start_date_iso
         ORDER BY mp.match_points DESC
         LIMIT 100`,
        [startBound, endBound]
      );
      data.push({ ...board, players });
    }

    return res.json({
      success: true,
      data,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getWeeklyLeaderboard error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 3) getPlayerPacks — available packs (isSold = 0), enriched with player info
// ---------------------------------------------------------------------------
export const getPlayerPacks = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req);

    const countRows = await getQueryData_football(
      `SELECT COUNT(*) AS total FROM tbl_player_packs WHERE isSold = 0 AND isActive = 1`
    );
    const total = countRows[0]?.total || 0;

    const packs = await getQueryData_football(
      `SELECT * FROM tbl_player_packs
       WHERE isSold = 0 AND isActive = 1
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    // collect all playerIds across packs, fetch once, then map back
    const allIds = new Set();
    for (const p of packs) {
      const ids = Array.isArray(p.player_ids) ? p.player_ids : JSON.parse(p.player_ids || "[]");
      p.player_ids = ids;
      ids.forEach((id) => allIds.add(id));
    }

    let playersById = {};
    if (allIds.size) {
      const idList = [...allIds];
      const rows = await getQueryData_football(
        `SELECT playerId, player_name, player_symbol, jersey_number, basePrice, contract_address
         FROM tbl_contract_players
         WHERE playerId IN (${idList.map(() => "?").join(",")})`,
        idList
      );
      playersById = Object.fromEntries(rows.map((r) => [String(r.playerId), r]));
    }

    const data = packs.map((p) => ({
      ...p,
      remaining: Math.max(0, (p.total_quantity || 0) - (p.sold_quantity || 0)),
      players: (p.player_ids || []).map((id) => playersById[String(id)] || { playerId: id }),
    }));

    return res.json({
      success: true,
      data,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getPlayerPacks error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 4) getTradeHistory — trades, filterable by playerId (and optional userAddress)
// ---------------------------------------------------------------------------
export const getTradeHistory = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req);
    const { userAddress, playerId } = req.query;

    const where = [];
    const params = [];
    if (userAddress) {
      where.push("LOWER(t.userId) = LOWER(?)");
      params.push(userAddress);
    }
    if (playerId) {
      where.push("t.playerId = ?");
      params.push(playerId);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const countRows = await getQueryData_football(
      `SELECT COUNT(*) AS total FROM tbl_player_trades t ${whereSql}`,
      params
    );
    const total = countRows[0]?.total || 0;

    const rows = await getQueryData_football(
      `SELECT
         t.id, t.userId, t.playerId, t.tokenAmount, t.price, t.type, t.txHash, t.createdAt,
         cp.player_name, cp.player_symbol, cp.jersey_number, cp.contract_address
       FROM tbl_player_trades t
       LEFT JOIN tbl_contract_players cp ON cp.playerId = t.playerId
       ${whereSql}
       ORDER BY t.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return res.json({
      success: true,
      data: rows,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getTradeHistory error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 5) getPlayerStats — per-player stats for a time range + paginated trades
//    Stats: currentPrice, 24H volume, market cap, holders, range (min/max)
// ---------------------------------------------------------------------------
export const getPlayerStats = async (req, res) => {
  try {
    const { playerId } = req.query;
    if (!playerId) return res.status(400).json({ success: false, message: "playerId required" });
    const { page, limit, offset } = getPagination(req);
    const { sqlInterval, label } = rangeToInterval(req.query.range);

    const [player] = await getQueryData_football(
      `SELECT playerId, player_name, player_symbol, jersey_number, basePrice,
              referenceShares, contract_address
       FROM tbl_contract_players WHERE playerId = ? LIMIT 1`,
      [playerId]
    );
    if (!player) return res.status(404).json({ success: false, message: "Player not found" });

    const dateFilter = sqlInterval ? `AND createdAt >= (NOW() - ${sqlInterval})` : "";

    const [stats] = await getQueryData_football(
      `SELECT
         COALESCE((SELECT price FROM tbl_player_trades WHERE playerId = ? ORDER BY id DESC LIMIT 1), ?) AS currentPrice,
         COALESCE(SUM(CASE WHEN createdAt >= (NOW() - INTERVAL 1 DAY) THEN tokenAmount ELSE 0 END), 0) AS volume24h,
         COALESCE(MIN(CASE WHEN createdAt >= (NOW() - INTERVAL 1 DAY) THEN price END), 0) AS low24h,
         COALESCE(MAX(CASE WHEN createdAt >= (NOW() - INTERVAL 1 DAY) THEN price END), 0) AS high24h,
         (SELECT COUNT(DISTINCT userId) FROM tbl_player_trades WHERE playerId = ?) AS holders
       FROM tbl_player_trades
       WHERE playerId = ?`,
      [playerId, player.basePrice, playerId, playerId]
    );

    const currentPrice = Number(stats?.currentPrice || player.basePrice || 0);
    const marketCap = currentPrice * Number(player.referenceShares || 0);

    // paginated trades for this player within the selected range
    const countRows = await getQueryData_football(
      `SELECT COUNT(*) AS total FROM tbl_player_trades WHERE playerId = ? ${dateFilter}`,
      [playerId]
    );
    const total = countRows[0]?.total || 0;

    const trades = await getQueryData_football(
      `SELECT id, userId, playerId, tokenAmount, price, type, txHash, createdAt
       FROM tbl_player_trades
       WHERE playerId = ? ${dateFilter}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
      [playerId, limit, offset]
    );

    return res.json({
      success: true,
      range: label,
      player,
      stats: {
        currentPrice,
        volume24h: Number(stats?.volume24h || 0),
        marketCap,
        holders: Number(stats?.holders || 0),
        range24h: { low: Number(stats?.low24h || 0), high: Number(stats?.high24h || 0) },
      },
      trades,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getPlayerStats error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 9) getHotPlayers — players ranked by trade volume over a range (1H/24H/7D/30D)
//    Includes jersey number; metrics computed from tbl_player_trades.
// ---------------------------------------------------------------------------
export const getHotPlayers = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req, 10);
    const { sqlInterval, label } = rangeToInterval(req.query.range || "24H");
    const dateFilter = sqlInterval ? `AND t.createdAt >= (NOW() - ${sqlInterval})` : "";

    const countRows = await getQueryData_football(
      `SELECT COUNT(DISTINCT t.playerId) AS total
       FROM tbl_player_trades t WHERE 1=1 ${dateFilter}`
    );
    const total = countRows[0]?.total || 0;

    const rows = await getQueryData_football(
      `SELECT
         cp.playerId,
         cp.player_name,
         cp.player_symbol,
         cp.jersey_number,
         COALESCE(cp.jersey_number, cp.player_symbol) AS jerseyNo,
         SUM(t.tokenAmount)        AS volume,
         COUNT(t.id)               AS tradeCount,
         ${latestPriceSubquery("cp.playerId")} AS currentPrice,
         ${priceAtIntervalSubquery("cp.playerId", sqlInterval)} AS prevPrice
       FROM tbl_player_trades t
       INNER JOIN tbl_contract_players cp ON cp.playerId = t.playerId
       WHERE 1=1 ${dateFilter}
       GROUP BY cp.playerId, cp.player_name, cp.player_symbol, cp.jersey_number
       ORDER BY volume DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const data = rows.map((r) => {
      const current = Number(r.currentPrice || 0);
      const prev = Number(r.prevPrice || 0);
      const changePct = prev ? Number((((current - prev) / prev) * 100).toFixed(2)) : 0;
      return {
        playerId: r.playerId,
        player_name: r.player_name,
        jerseyNo: r.jerseyNo,
        volume: Number(r.volume || 0),
        tradeCount: Number(r.tradeCount || 0),
        currentPrice: current,
        priceChangePct: changePct,
      };
    });

    return res.json({
      success: true,
      range: label,
      data,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getHotPlayers error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
