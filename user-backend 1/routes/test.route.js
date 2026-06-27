import { Router } from "express";

// Home / market / leaderboard / packs / player stats
import {
  getScheduleMatches,
  getWeeklyLeaderboard,
  getPlayerPacks,
  getTradeHistory,
  getPlayerStats,
  getHotPlayers,
} from "../controllers/home.controller.js";

import {
  getMarketStats,
  getPlayers,
  getMarketAnalytics,
} from "../controllers/market.controller.js";

import {
  setWatchlist,
  removeWatchlist,
  getUserWatchlist,
} from "../controllers/watchlist.controller.js";

import {
  getPortfolioStats,
  getUserHolding,
  getPerformanceStats,
} from "../controllers/portfolio.controller.js";

import { getUserTrades, getAllActivity } from "../controllers/activity.controller.js";
import { getMyProfile, editProfile } from "../controllers/profile.controller.js";

// Blockchain / wallet actions
import {
  buyToken,
  sellToken,
  depositBNB,
  buyPacks,
  openPacks,
  buyPICKX,
  claimReferralReward,
  setLabel,
  getPlayerChart,
  withdraw,
} from "../controllers/test.controller.js";

const router = Router();

// Health check
router.get("/health", (req, res) =>
  res.status(200).json({
    success: true,
    status: "ok",
    service: "fanpick API",
    timestamp: new Date().toISOString(),
  })
);

// ----------------------------- Home -----------------------------
router.get("/schedule-matches", getScheduleMatches); // 1
router.get("/weekly-leaderboard", getWeeklyLeaderboard); // 2
router.get("/player-packs", getPlayerPacks); // 3
router.get("/trade-history", getTradeHistory); // 4
router.get("/player-stats", getPlayerStats); // 5
router.get("/hot-players", getHotPlayers); // 9
router.get("/player-chart", getPlayerChart);

// ----------------------------- Market -----------------------------
router.get("/market-stats", getMarketStats); // 6
router.get("/players", getPlayers); // 7
router.get("/market-analytics", getMarketAnalytics); // 10

// ----------------------------- Watchlist -----------------------------
router.post("/watchlist", setWatchlist); // 5b setWhitelisted
router.delete("/watchlist", removeWatchlist); // 11
router.get("/watchlist", getUserWatchlist); // 8

// ----------------------------- Portfolio -----------------------------
router.get("/portfolio-stats", getPortfolioStats); // 12
router.get("/user-holding", getUserHolding); // 13
router.get("/performance-stats", getPerformanceStats); // 14

// ----------------------------- Activity -----------------------------
router.get("/user-trades", getUserTrades); // 15
router.get("/activity", getAllActivity); // 16

// ----------------------------- Profile -----------------------------
router.get("/profile", getMyProfile); // 17
router.put("/profile", editProfile); // 18

// ----------------------------- Blockchain / wallet -----------------------------
router.post("/buy", buyToken);
router.post("/sell", sellToken);
router.post("/deposit-bnb", depositBNB);
router.post("/buy-packs", buyPacks);
router.post("/open-packs", openPacks);
router.post("/buy-pickx", buyPICKX);
router.post("/claim-referral", claimReferralReward);
router.post("/set-label", setLabel);
router.post("/withdraw", withdraw);

export default router;
