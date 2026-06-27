// OpenAPI 3.0 specification for the FanPick User Backend.
// Served via swagger-ui-express at /api-docs (see api.js).

const pageParams = [
  { in: "query", name: "page", schema: { type: "integer", default: 1 }, description: "Page number" },
  { in: "query", name: "limit", schema: { type: "integer", default: 20 }, description: "Items per page (max 100)" },
];

const rangeParam = {
  in: "query",
  name: "range",
  schema: { type: "string", enum: ["1H", "24H", "7D", "30D", "90D", "1Y", "ALL"], default: "24H" },
  description: "Time range filter",
};

const ok = (description = "Successful response") => ({
  description,
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: {
          success: { type: "boolean", example: true },
          data: {},
          pagination: { $ref: "#/components/schemas/Pagination" },
        },
      },
    },
  },
});

export const swaggerSpec = {
  openapi: "3.0.3",
  info: {
    title: "FanPick API",
    version: "1.0.0",
    description:
      "Football player trading platform — Home, Market, Portfolio, Activity, Watchlist and Profile APIs.",
  },
  servers: [
    { url: "/api/v1", description: "Default base path" },
  ],
  tags: [
    { name: "Home", description: "Matches, leaderboards, packs, player stats" },
    { name: "Market", description: "Market stats, players, analytics" },
    { name: "Watchlist", description: "User watchlist management" },
    { name: "Portfolio", description: "Holdings & performance" },
    { name: "Activity", description: "Trades & combined activity feed" },
    { name: "Profile", description: "User profile" },
    { name: "Blockchain", description: "On-chain wallet actions" },
  ],
  components: {
    schemas: {
      Pagination: {
        type: "object",
        properties: {
          page: { type: "integer", example: 1 },
          limit: { type: "integer", example: 20 },
          total: { type: "integer", example: 135 },
          totalPages: { type: "integer", example: 7 },
        },
      },
      Error: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string" },
        },
      },
    },
  },
  paths: {
    "/health": {
      get: { tags: ["Home"], summary: "Health check", responses: { 200: ok() } },
    },

    // ---------------- Home ----------------
    "/schedule-matches": {
      get: {
        tags: ["Home"],
        summary: "1) Scheduled matches grouped by date",
        parameters: [
          ...pageParams,
          {
            in: "query",
            name: "Status",
            schema: { type: "string" },
            description: "Comma list: notstarted,live,completed",
          },
        ],
        responses: { 200: ok("Matches grouped by date") },
      },
    },
    "/weekly-leaderboard": {
      get: {
        tags: ["Home"],
        summary: "2) Weekly leaderboards + players in that window (with role)",
        parameters: pageParams,
        responses: { 200: ok() },
      },
    },
    "/player-packs": {
      get: {
        tags: ["Home"],
        summary: "3) Available player packs (isSold = 0) with player details",
        parameters: pageParams,
        responses: { 200: ok() },
      },
    },
    "/trade-history": {
      get: {
        tags: ["Home"],
        summary: "4) Trade history (filter by playerId / userAddress)",
        parameters: [
          ...pageParams,
          { in: "query", name: "playerId", schema: { type: "integer" } },
          { in: "query", name: "userAddress", schema: { type: "string" } },
        ],
        responses: { 200: ok() },
      },
    },
    "/player-stats": {
      get: {
        tags: ["Home"],
        summary: "5) Player stats (24H volume, market cap, holders, 24H range) + trades",
        parameters: [
          { in: "query", name: "playerId", required: true, schema: { type: "integer" } },
          rangeParam,
          ...pageParams,
        ],
        responses: { 200: ok(), 404: { description: "Player not found" } },
      },
    },
    "/hot-players": {
      get: {
        tags: ["Home"],
        summary: "9) Hot players by trade volume (with jersey number)",
        parameters: [rangeParam, ...pageParams],
        responses: { 200: ok() },
      },
    },
    "/player-chart": {
      get: {
        tags: ["Home"],
        summary: "Player price chart series",
        parameters: [
          { in: "query", name: "playerId", required: true, schema: { type: "integer" } },
          { in: "query", name: "range", schema: { type: "string", enum: ["D", "W", "M", "Y"], default: "W" } },
        ],
        responses: { 200: ok() },
      },
    },

    // ---------------- Market ----------------
    "/market-stats": {
      get: {
        tags: ["Market"],
        summary: "6) Market stats — jersey no, role, price, 24H %, market cap",
        parameters: [
          {
            in: "query",
            name: "filter",
            schema: { type: "string", enum: ["all", "pending", "gainers", "losers", "new"], default: "all" },
          },
          ...pageParams,
        ],
        responses: { 200: ok() },
      },
    },
    "/players": {
      get: {
        tags: ["Market"],
        summary: "7) Players market with filters & sorting",
        parameters: [
          ...pageParams,
          { in: "query", name: "search", schema: { type: "string" }, description: "name / symbol / jersey number" },
          { in: "query", name: "team", schema: { type: "string" } },
          { in: "query", name: "role", schema: { type: "string" } },
          { in: "query", name: "minPrice", schema: { type: "number" } },
          { in: "query", name: "maxPrice", schema: { type: "number" } },
          { in: "query", name: "minMarketCap", schema: { type: "number" } },
          { in: "query", name: "maxMarketCap", schema: { type: "number" } },
          { in: "query", name: "matchId", schema: { type: "string" } },
          {
            in: "query",
            name: "sortBy",
            schema: { type: "string", enum: ["marketCap", "price", "change24h", "volume"], default: "marketCap" },
          },
          { in: "query", name: "order", schema: { type: "string", enum: ["asc", "desc"], default: "desc" } },
        ],
        responses: { 200: ok() },
      },
    },
    "/market-analytics": {
      get: {
        tags: ["Market"],
        summary: "10) Market analytics — market cap, volume, traders, sentiment, series",
        parameters: [rangeParam],
        responses: { 200: ok() },
      },
    },

    // ---------------- Watchlist ----------------
    "/watchlist": {
      get: {
        tags: ["Watchlist"],
        summary: "8) Get user watchlist with player details",
        parameters: [
          ...pageParams,
          { in: "query", name: "privyUserId", schema: { type: "string" } },
          { in: "query", name: "userId", schema: { type: "integer" } },
        ],
        responses: { 200: ok() },
      },
      post: {
        tags: ["Watchlist"],
        summary: "5b) setWhitelisted — add a player to the watchlist",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["playerId"],
                properties: {
                  playerId: { type: "integer" },
                  privyUserId: { type: "string" },
                  userId: { type: "integer" },
                },
              },
            },
          },
        },
        responses: { 200: ok(), 404: { description: "User not found" } },
      },
      delete: {
        tags: ["Watchlist"],
        summary: "11) Remove a player from the watchlist",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["playerId"],
                properties: {
                  playerId: { type: "integer" },
                  privyUserId: { type: "string" },
                  userId: { type: "integer" },
                },
              },
            },
          },
        },
        responses: { 200: ok(), 404: { description: "User not found" } },
      },
    },

    // ---------------- Portfolio ----------------
    "/portfolio-stats": {
      get: {
        tags: ["Portfolio"],
        summary: "12) Portfolio stats — invested, P&L 24H, P&L %, total value",
        parameters: [{ in: "query", name: "userAddress", required: true, schema: { type: "string" } }],
        responses: { 200: ok() },
      },
    },
    "/user-holding": {
      get: {
        tags: ["Portfolio"],
        summary: "13) User holdings (filter all|profit|loss)",
        parameters: [
          { in: "query", name: "userAddress", required: true, schema: { type: "string" } },
          { in: "query", name: "filter", schema: { type: "string", enum: ["all", "profit", "loss"], default: "all" } },
          ...pageParams,
        ],
        responses: { 200: ok() },
      },
    },
    "/performance-stats": {
      get: {
        tags: ["Portfolio"],
        summary: "14) Performance — value, best/worst day, win rate, summary",
        parameters: [
          { in: "query", name: "userAddress", required: true, schema: { type: "string" } },
          { in: "query", name: "range", schema: { type: "string", enum: ["7D", "30D", "90D", "1Y", "ALL"], default: "30D" } },
        ],
        responses: { 200: ok() },
      },
    },

    // ---------------- Activity ----------------
    "/user-trades": {
      get: {
        tags: ["Activity"],
        summary: "15) User trades (filter all|buy|sell)",
        parameters: [
          { in: "query", name: "userAddress", required: true, schema: { type: "string" } },
          { in: "query", name: "filter", schema: { type: "string", enum: ["all", "buy", "sell"], default: "all" } },
          ...pageParams,
        ],
        responses: { 200: ok() },
      },
    },
    "/activity": {
      get: {
        tags: ["Activity"],
        summary: "16) Combined activity — deposits, withdrawals, packs, trades",
        parameters: [
          { in: "query", name: "userAddress", required: true, schema: { type: "string" } },
          {
            in: "query",
            name: "filter",
            schema: {
              type: "string",
              enum: ["all", "deposit", "withdraw", "buy_pack", "open_pack", "buy_player", "sell_player"],
              default: "all",
            },
          },
          ...pageParams,
        ],
        responses: { 200: ok() },
      },
    },

    // ---------------- Profile ----------------
    "/profile": {
      get: {
        tags: ["Profile"],
        summary: "17) Get my profile",
        parameters: [
          { in: "query", name: "privyUserId", schema: { type: "string" } },
          { in: "query", name: "userId", schema: { type: "integer" } },
        ],
        responses: { 200: ok(), 404: { description: "User not found" } },
      },
      put: {
        tags: ["Profile"],
        summary: "18) Edit my profile",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  privyUserId: { type: "string" },
                  userId: { type: "integer" },
                  photo: { type: "string" },
                  name: { type: "string" },
                  bio: { type: "string" },
                  email: { type: "string" },
                  location: { type: "string" },
                  twitter: { type: "string" },
                  label: { type: "string" },
                },
              },
            },
          },
        },
        responses: { 200: ok(), 404: { description: "User not found" } },
      },
    },

    // ---------------- Blockchain ----------------
    "/buy": {
      post: {
        tags: ["Blockchain"],
        summary: "Buy a player token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["tokenAddress", "tokenAmount", "userId"],
                properties: {
                  tokenAddress: { type: "string" },
                  tokenAmount: { type: "string" },
                  userId: { type: "integer" },
                },
              },
            },
          },
        },
        responses: { 200: ok() },
      },
    },
    "/sell": {
      post: {
        tags: ["Blockchain"],
        summary: "Sell a player token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["tokenAddress", "tokenAmount", "userId"],
                properties: {
                  tokenAddress: { type: "string" },
                  tokenAmount: { type: "string" },
                  userId: { type: "integer" },
                },
              },
            },
          },
        },
        responses: { 200: ok() },
      },
    },
    "/claim-referral": {
      post: {
        tags: ["Blockchain"],
        summary: "Claim referral income",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { type: "object", required: ["userId"], properties: { userId: { type: "integer" } } },
            },
          },
        },
        responses: { 200: ok() },
      },
    },
    "/set-label": {
      post: {
        tags: ["Blockchain"],
        summary: "Set a user label (once)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["systemAccount", "label"],
                properties: { systemAccount: { type: "string" }, label: { type: "string" } },
              },
            },
          },
        },
        responses: { 200: ok() },
      },
    },
    "/withdraw": {
      post: {
        tags: ["Blockchain"],
        summary: "Withdraw USDT from the user's smart account",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["uid", "withdrawAddress", "amount"],
                properties: {
                  uid: { type: "integer" },
                  withdrawAddress: { type: "string" },
                  amount: { type: "string" },
                },
              },
            },
          },
        },
        responses: { 200: ok() },
      },
    },
  },
};

export default swaggerSpec;
