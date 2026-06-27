import { getQueryData_football } from "../config/db.js";
import { getPagination, buildPagination } from "../helper/queryHelpers.js";

// ---------------------------------------------------------------------------
// 15) getUserTrades — filter all|buy|sell from tbl_player_trades
// ---------------------------------------------------------------------------
export const getUserTrades = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req);
    const userAddress = req.query.userAddress;
    if (!userAddress) return res.status(400).json({ success: false, message: "userAddress required" });
    const filter = String(req.query.filter || "all").toLowerCase();

    const where = ["LOWER(t.userId) = LOWER(?)"];
    const params = [userAddress];
    if (filter === "buy" || filter === "sell") {
      where.push("t.type = ?");
      params.push(filter);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const countRows = await getQueryData_football(
      `SELECT COUNT(*) AS total FROM tbl_player_trades t ${whereSql}`,
      params
    );
    const total = countRows[0]?.total || 0;

    const rows = await getQueryData_football(
      `SELECT
         t.id, t.playerId, t.tokenAmount, t.price, t.type, t.txHash, t.createdAt,
         (t.tokenAmount * t.price) AS amount,
         cp.player_name, cp.player_symbol, cp.jersey_number,
         COALESCE(cp.jersey_number, cp.player_symbol) AS jerseyNo
       FROM tbl_player_trades t
       LEFT JOIN tbl_contract_players cp ON cp.playerId = t.playerId
       ${whereSql}
       ORDER BY t.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return res.json({
      success: true,
      filter,
      data: rows,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getUserTrades error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 16) getAllActivity — deposits, withdrawals, buy/open packs, buy/sell players
//     filter: all | deposit | withdraw | buy_pack | open_pack | buy_player | sell_player
// ---------------------------------------------------------------------------
export const getAllActivity = async (req, res) => {
  try {
    const { page, limit, offset } = getPagination(req);
    const userAddress = req.query.userAddress;
    if (!userAddress) return res.status(400).json({ success: false, message: "userAddress required" });
    const filter = String(req.query.filter || "all").toLowerCase();

    const unionSql = `
      SELECT 'buy_player' AS activityType, t.id AS refId, t.playerId AS itemId,
             t.tokenAmount AS quantity, t.price AS price, (t.tokenAmount*t.price) AS amount,
             t.txHash AS txHash, t.createdAt AS createdAt
        FROM tbl_player_trades t
        WHERE LOWER(t.userId)=LOWER(?) AND t.type='buy'
      UNION ALL
      SELECT 'sell_player', t.id, t.playerId, t.tokenAmount, t.price, (t.tokenAmount*t.price),
             t.txHash, t.createdAt
        FROM tbl_player_trades t
        WHERE LOWER(t.userId)=LOWER(?) AND t.type='sell'
      UNION ALL
      SELECT 'buy_pack', pp.id, pp.pack_id, pp.quantity, pp.price, (pp.price*pp.quantity),
             pp.txHash, pp.createdAt
        FROM tbl_pack_purchases pp
        WHERE LOWER(pp.userId)=LOWER(?)
      UNION ALL
      SELECT 'open_pack', pp.id, pp.pack_id, pp.quantity, pp.price, (pp.price*pp.quantity),
             pp.txHash, pp.openedAt
        FROM tbl_pack_purchases pp
        WHERE LOWER(pp.userId)=LOWER(?) AND pp.isOpened=1 AND pp.openedAt IS NOT NULL
      UNION ALL
      SELECT 'deposit', w.id, NULL, NULL, NULL, w.amount, w.txHash, w.createdAt
        FROM tbl_wallet_transactions w
        WHERE LOWER(w.userId)=LOWER(?) AND w.type='deposit'
      UNION ALL
      SELECT 'withdraw', w.id, NULL, NULL, NULL, w.amount, w.txHash, w.createdAt
        FROM tbl_wallet_transactions w
        WHERE LOWER(w.userId)=LOWER(?) AND w.type='withdraw'
    `;
    const unionParams = [userAddress, userAddress, userAddress, userAddress, userAddress, userAddress];

    const filterSql = filter === "all" ? "" : "WHERE activityType = ?";
    const filterParams = filter === "all" ? [] : [filter];

    const countRows = await getQueryData_football(
      `SELECT COUNT(*) AS total FROM (${unionSql}) AS act ${filterSql}`,
      [...unionParams, ...filterParams]
    );
    const total = countRows[0]?.total || 0;

    const rows = await getQueryData_football(
      `SELECT * FROM (${unionSql}) AS act
       ${filterSql}
       ORDER BY createdAt DESC
       LIMIT ? OFFSET ?`,
      [...unionParams, ...filterParams, limit, offset]
    );

    return res.json({
      success: true,
      filter,
      data: rows,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getAllActivity error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
