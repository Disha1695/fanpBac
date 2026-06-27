import { getQueryData_football } from "../config/db.js";
import { getPagination, buildPagination, rangeToInterval } from "../helper/queryHelpers.js";

// Aggregate a user's current holdings from their buy/sell trade rows.
// Returns one row per player that the user has net positive quantity in
// (plus closed positions when includeClosed = true).
async function computeHoldings(userAddress, includeClosed = false) {
  const rows = await getQueryData_football(
    `SELECT
       t.playerId,
       cp.player_name,
       cp.player_symbol,
       cp.jersey_number,
       COALESCE(cp.jersey_number, cp.player_symbol) AS jerseyNo,
       cp.referenceShares,
       SUM(CASE WHEN t.type = 'buy'  THEN t.tokenAmount ELSE 0 END) AS buyQty,
       SUM(CASE WHEN t.type = 'sell' THEN t.tokenAmount ELSE 0 END) AS sellQty,
       SUM(CASE WHEN t.type = 'buy'  THEN t.tokenAmount * t.price ELSE 0 END) AS buyCost,
       SUM(CASE WHEN t.type = 'sell' THEN t.tokenAmount * t.price ELSE 0 END) AS sellProceeds,
       COALESCE((SELECT price FROM tbl_player_trades x WHERE x.playerId = t.playerId ORDER BY x.id DESC LIMIT 1), cp.basePrice) AS currentPrice,
       (SELECT price FROM tbl_player_trades x WHERE x.playerId = t.playerId AND x.createdAt <= (NOW() - INTERVAL 1 DAY) ORDER BY x.id DESC LIMIT 1) AS price24hAgo
     FROM tbl_player_trades t
     INNER JOIN tbl_contract_players cp ON cp.playerId = t.playerId
     WHERE LOWER(t.userId) = LOWER(?)
     GROUP BY t.playerId, cp.player_name, cp.player_symbol, cp.jersey_number, cp.referenceShares, cp.basePrice`,
    [userAddress]
  );

  return rows
    .map((r) => {
      const buyQty = Number(r.buyQty || 0);
      const sellQty = Number(r.sellQty || 0);
      const qty = buyQty - sellQty;
      const avgPrice = buyQty ? Number(r.buyCost) / buyQty : 0;
      const currentPrice = Number(r.currentPrice || 0);
      const price24hAgo = Number(r.price24hAgo || 0);
      const value = qty * currentPrice;
      const invested = qty * avgPrice;
      const pnl = value - invested; // unrealized
      const pnlPct = invested ? Number(((pnl / invested) * 100).toFixed(2)) : 0;
      const value24hAgo = price24hAgo ? qty * price24hAgo : value;
      return {
        playerId: r.playerId,
        player_name: r.player_name,
        jerseyNo: r.jerseyNo,
        qty,
        avgPrice: Number(avgPrice.toFixed(8)),
        currentPrice,
        value: Number(value.toFixed(8)),
        invested: Number(invested.toFixed(8)),
        pnl: Number(pnl.toFixed(8)),
        pnlPct,
        pnl24h: Number((value - value24hAgo).toFixed(8)),
      };
    })
    .filter((h) => includeClosed || h.qty > 0);
}

// ---------------------------------------------------------------------------
// 12) getPortfolioStats — Total Invested, P&L(24H), P&L(%), Total Value
// ---------------------------------------------------------------------------
export const getPortfolioStats = async (req, res) => {
  try {
    const userAddress = req.query.userAddress;
    if (!userAddress) return res.status(400).json({ success: false, message: "userAddress required" });

    const holdings = await computeHoldings(userAddress);
    const totalInvested = holdings.reduce((s, h) => s + h.invested, 0);
    const totalValue = holdings.reduce((s, h) => s + h.value, 0);
    const pnl24h = holdings.reduce((s, h) => s + h.pnl24h, 0);
    const totalPnl = totalValue - totalInvested;

    return res.json({
      success: true,
      data: {
        totalInvested: Number(totalInvested.toFixed(8)),
        totalPortfolioValue: Number(totalValue.toFixed(8)),
        pnl24h: Number(pnl24h.toFixed(8)),
        pnl24hPct: totalValue - pnl24h ? Number(((pnl24h / (totalValue - pnl24h)) * 100).toFixed(2)) : 0,
        totalPnl: Number(totalPnl.toFixed(8)),
        pnlPct: totalInvested ? Number(((totalPnl / totalInvested) * 100).toFixed(2)) : 0,
        holdingsCount: holdings.length,
      },
    });
  } catch (err) {
    console.error("getPortfolioStats error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 13) getUserHolding — filter all|profit|loss
//     Returns playerNo, qty, avg price, value, P&L + totals
// ---------------------------------------------------------------------------
export const getUserHolding = async (req, res) => {
  try {
    const userAddress = req.query.userAddress;
    if (!userAddress) return res.status(400).json({ success: false, message: "userAddress required" });
    const filter = String(req.query.filter || "all").toLowerCase();
    const { page, limit, offset } = getPagination(req);

    let holdings = await computeHoldings(userAddress);
    const totalValue = holdings.reduce((s, h) => s + h.value, 0);
    const totalInvested = holdings.reduce((s, h) => s + h.invested, 0);
    const gainPct = totalInvested ? Number((((totalValue - totalInvested) / totalInvested) * 100).toFixed(2)) : 0;

    if (filter === "profit") holdings = holdings.filter((h) => h.pnl > 0);
    else if (filter === "loss") holdings = holdings.filter((h) => h.pnl < 0);

    const total = holdings.length;
    const pageData = holdings.slice(offset, offset + limit).map((h) => ({
      playerId: h.playerId,
      player_name: h.player_name,
      jerseyNo: h.jerseyNo,
      qty: h.qty,
      avgPrice: h.avgPrice,
      value: h.value,
      pnl: h.pnl,
      pnlPct: h.pnlPct,
    }));

    return res.json({
      success: true,
      filter,
      totals: {
        totalHoldingValue: Number(totalValue.toFixed(8)),
        gainPct,
      },
      data: pageData,
      pagination: buildPagination(page, limit, total),
    });
  } catch (err) {
    console.error("getUserHolding error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// 14) getPerformanceStats — filter 7D|30D|90D|1Y|ALL
//     Returns portfolio value, best day, worst day, win rate +
//     performance summary (total returns, deposits, withdrawals, current value)
// ---------------------------------------------------------------------------
export const getPerformanceStats = async (req, res) => {
  try {
    const userAddress = req.query.userAddress;
    if (!userAddress) return res.status(400).json({ success: false, message: "userAddress required" });
    const { sqlInterval, label } = rangeToInterval(req.query.range || "30D");
    const dateFilter = sqlInterval ? `AND createdAt >= (NOW() - ${sqlInterval})` : "";

    const holdings = await computeHoldings(userAddress);
    const currentValue = holdings.reduce((s, h) => s + h.value, 0);

    // daily net cash flow (sell proceeds - buy cost) within range -> best/worst day
    const daily = await getQueryData_football(
      `SELECT DATE(createdAt) AS day,
              SUM(CASE WHEN type='sell' THEN tokenAmount*price ELSE -tokenAmount*price END) AS netFlow
       FROM tbl_player_trades
       WHERE LOWER(userId) = LOWER(?) ${dateFilter}
       GROUP BY DATE(createdAt)
       ORDER BY netFlow DESC`,
      [userAddress]
    );
    const bestDay = daily[0] ? { date: daily[0].day, value: Number(daily[0].netFlow) } : null;
    const worstDay = daily.length ? { date: daily[daily.length - 1].day, value: Number(daily[daily.length - 1].netFlow) } : null;

    // win rate: sells priced above the player's overall average buy price
    const [winRow] = await getQueryData_football(
      `SELECT
         SUM(CASE WHEN s.price > b.avgBuy THEN 1 ELSE 0 END) AS wins,
         COUNT(*) AS totalSells
       FROM tbl_player_trades s
       JOIN (
         SELECT playerId, AVG(price) AS avgBuy
         FROM tbl_player_trades WHERE type='buy' AND LOWER(userId)=LOWER(?)
         GROUP BY playerId
       ) b ON b.playerId = s.playerId
       WHERE s.type='sell' AND LOWER(s.userId)=LOWER(?) ${dateFilter.replace(/createdAt/g, "s.createdAt")}`,
      [userAddress, userAddress]
    );
    const totalSells = Number(winRow?.totalSells || 0);
    const winRate = totalSells ? Number((((winRow.wins || 0) / totalSells) * 100).toFixed(2)) : 0;

    // deposits / withdrawals from wallet transactions
    const [wallet] = await getQueryData_football(
      `SELECT
         COALESCE(SUM(CASE WHEN type='deposit'  THEN amount ELSE 0 END),0) AS deposits,
         COALESCE(SUM(CASE WHEN type='withdraw' THEN amount ELSE 0 END),0) AS withdrawals
       FROM tbl_wallet_transactions WHERE LOWER(userId)=LOWER(?)`,
      [userAddress]
    );
    const deposits = Number(wallet?.deposits || 0);
    const withdrawals = Number(wallet?.withdrawals || 0);
    const totalReturn = currentValue + withdrawals - deposits;

    return res.json({
      success: true,
      range: label,
      data: {
        portfolioValue: Number(currentValue.toFixed(8)),
        bestDay,
        worstDay,
        winRate,
        performanceSummary: {
          totalReturn: Number(totalReturn.toFixed(8)),
          totalDeposits: deposits,
          totalWithdrawals: withdrawals,
          currentValue: Number(currentValue.toFixed(8)),
        },
      },
    });
  } catch (err) {
    console.error("getPerformanceStats error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
