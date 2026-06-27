import { getQueryData_user, getQueryData_football } from "../config/db.js";
import { getPagination, buildPagination } from "../helper/queryHelpers.js";

// Resolve a user row from either privyUserId or numeric userId.
async function findUser({ privyUserId, userId }) {
  if (privyUserId) {
    const rows = await getQueryData_user(
      `SELECT id, privy_id, watchlist FROM tbl_users WHERE privy_id = ? LIMIT 1`,
      [privyUserId]
    );
    return rows[0] || null;
  }
  if (userId) {
    const rows = await getQueryData_user(
      `SELECT id, privy_id, watchlist FROM tbl_users WHERE id = ? LIMIT 1`,
      [userId]
    );
    return rows[0] || null;
  }
  return null;
}

function parseWatchlist(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// 5b) setWhitelisted — add a player to the user's watchlist
// ---------------------------------------------------------------------------
export const setWatchlist = async (req, res) => {
  try {
    const { privyUserId, userId, playerId } = req.body;
    if (!playerId) return res.status(400).json({ success: false, message: "playerId required" });

    const user = await findUser({ privyUserId, userId });
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const list = parseWatchlist(user.watchlist);
    const pid = Number(playerId);
    if (!list.map(Number).includes(pid)) list.push(pid);

    await getQueryData_user(`UPDATE tbl_users SET watchlist = ? WHERE id = ?`, [
      JSON.stringify(list),
      user.id,
    ]);

    return res.json({ success: true, message: "Added to watchlist", watchlist: list });
  } catch (err) {
    console.error("setWatchlist error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 11) removeWatchlist — remove a player from the user's watchlist
// ---------------------------------------------------------------------------
export const removeWatchlist = async (req, res) => {
  try {
    const { privyUserId, userId, playerId } = req.body;
    if (!playerId) return res.status(400).json({ success: false, message: "playerId required" });

    const user = await findUser({ privyUserId, userId });
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const pid = Number(playerId);
    const list = parseWatchlist(user.watchlist).map(Number).filter((id) => id !== pid);

    await getQueryData_user(`UPDATE tbl_users SET watchlist = ? WHERE id = ?`, [
      JSON.stringify(list),
      user.id,
    ]);

    return res.json({ success: true, message: "Removed from watchlist", watchlist: list });
  } catch (err) {
    console.error("removeWatchlist error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 8) getUserWatchlist — return watchlisted players with details + pagination
// ---------------------------------------------------------------------------
export const getUserWatchlist = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req);
    const user = await findUser({
      privyUserId: req.query.privyUserId,
      userId: req.query.userId,
    });
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const list = parseWatchlist(user.watchlist).map(Number);
    const total = list.length;
    if (!total) {
      return res.json({ success: true, data: [], pagination: buildPagination(page, limit, 0) });
    }

    const pageIds = list.slice(offset, offset + limit);
    let players = [];
    if (pageIds.length) {
      // A watchlisted id may be a contract playerId, a jersey_number, or a
      // player_symbol — match on any of them so the player is always resolved.
      const ph = pageIds.map(() => "?").join(",");
      players = await getQueryData_football(
        `SELECT
           cp.playerId, cp.player_name, cp.player_symbol, cp.jersey_number,
           COALESCE(cp.jersey_number, cp.player_symbol) AS jerseyNo,
           cp.basePrice, cp.referenceShares, cp.contract_address,
           COALESCE((SELECT price FROM tbl_player_trades t WHERE t.playerId = cp.playerId ORDER BY t.id DESC LIMIT 1), cp.basePrice) AS currentPrice,
           (SELECT price FROM tbl_player_trades t WHERE t.playerId = cp.playerId AND t.createdAt <= (NOW() - INTERVAL 1 DAY) ORDER BY t.id DESC LIMIT 1) AS price24hAgo
         FROM tbl_contract_players cp
         WHERE cp.playerId IN (${ph})
            OR cp.jersey_number IN (${ph})
            OR cp.player_symbol IN (${ph})`,
        [...pageIds, ...pageIds, ...pageIds]
      );
    }

    // index resolved players by every id they could be referenced as
    const byId = {};
    for (const r of players) {
      [r.playerId, r.jersey_number, r.player_symbol].forEach((k) => {
        if (k !== null && k !== undefined) byId[String(k)] = r;
      });
    }

    // preserve watchlist order; include a fallback entry for unresolved ids so
    // `data` never silently drops a watchlisted player.
    const data = pageIds.map((id) => {
      const r = byId[String(id)];
      if (!r) return { watchlistId: id, playerId: id, resolved: false };
      const current = Number(r.currentPrice || 0);
      const prev = Number(r.price24hAgo || 0);
      return {
        watchlistId: id,
        playerId: r.playerId,
        player_name: r.player_name,
        jerseyNo: r.jerseyNo,
        price: current,
        priceChange24hPct: prev ? Number((((current - prev) / prev) * 100).toFixed(2)) : 0,
        marketCap: current * Number(r.referenceShares || 0),
        resolved: true,
      };
    });

    return res.json({ success: true, data, pagination: buildPagination(page, limit, total) });
  } catch (err) {
    console.error("getUserWatchlist error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
