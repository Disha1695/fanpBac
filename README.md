# Fanpick — Backend & Blockchain Platform

Fanpick is a **fantasy player-token platform** built on the **BNB Smart Chain (BSC)**.
Users register, deposit funds, and trade tokens that represent real sports players.
Player prices move on an on-chain liquidity pool, and users earn rewards through
referrals, leaderboards, and "FanPoints".

This repository contains everything that powers the platform end-to-end:

| Layer                    | Folder                           | What it does                                                                                                           |
| ------------------------ | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Smart Contracts**      | [`SolodityCode/`](SolodityCode/) | The on-chain logic — tokens, trading, rewards, packs. Deployed on BSC Testnet.                                         |
| **Subgraph (Indexer)**   | [`subgraph/`](subgraph/)         | Listens to blockchain events and turns them into a fast, queryable database (via The Graph).                           |
| **Auth + Sync Backend**  | [`backend/`](backend/)           | Node.js server: user authentication, Privy webhooks, and a service that mirrors blockchain data into our own MySQL database. |
| **User API**             | [`user-backend 1/`](user-backend%201/) | Node.js server that the **frontend app** calls — home, market, portfolio, watchlist, profile screens, plus on-chain wallet actions (buy/sell, deposit, packs, withdraw). |

---

## 1. The Big Picture (How it all connects)

```
                                              ┌─────────────────────────┐
                                              │   BNB Smart Chain        │
   Frontend App                               │   (Smart Contracts)      │
        │                                      │  Factory, LiquidityPool, │
        │   buy / sell / deposit / withdraw ──►│  PickX, FanPoints, etc.   │
        │   (User API)                         └───────────┬─────────────┘
        │                                                  │ emits "events"
        │                                                  ▼
        │   screens: home, market,             ┌─────────────────────────┐
        │   portfolio, watchlist, profile      │   Subgraph (The Graph)   │
        │                                       │   indexes all events     │
        ▼                                       └───────────┬─────────────┘
 ┌──────────────────┐                              GraphQL  │ query
 │   User API       │                                       ▼
 │ (user-backend 1) │                          ┌─────────────────────────────┐
 └────────┬─────────┘                          │  Auth + Sync Backend         │
          │                                     │  (backend/)                  │
          │                                     │  • Privy login & webhooks    │
          │                                     │  • Sync Service polls /10s ──┼──┐
          ▼                                     └─────────────────────────────┘  │
 ┌────────────────────────────────────────────────────────────────────────┐    │
 │                          MySQL Databases                                  │◄──┘
 │   fanpick_user (accounts, raw events)  +  fanpick_football (game data)    │
 └────────────────────────────────────────────────────────────────────────┘
```

**In plain words:**

1. Everything important happens **on the blockchain** (deposits, trades, rewards).
2. The **Subgraph** watches the blockchain and records every event.
3. The **Auth + Sync Backend** (`backend/`) handles **Privy login/webhooks** and runs a
   **Sync Service** that copies blockchain data into MySQL every 10 seconds — so the app
   can read it instantly without hitting the blockchain each time.
4. The **User API** (`user-backend 1/`) is what the **frontend app** actually talks to. It
   reads from MySQL to power the user screens (home, market, portfolio, etc.) and sends
   on-chain transactions (buy/sell, deposit, packs, withdraw) on the user's behalf.

---

## 2. Smart Contracts (`SolodityCode/`)

Written in Solidity, deployed on **BSC Testnet (chainId 97)**. Built with Hardhat.

| Contract           | Responsibility                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------- |
| **Factory**        | The central hub — creates player tokens, leaderboards, and handles pack purchases/openings. |
| **PickX**          | The platform's internal currency. Users deposit USDT and receive PICKX.                     |
| **PlayerToken**    | One token per player (e.g. "Virat Kohli / VK18"). Created dynamically for each player.      |
| **LiquidityPool**  | The trading engine — sets player token prices and handles Buy/Sell.                         |
| **UserManagement** | Tracks registrations, deposits, redeems, and referral/leaderboard rewards.                  |
| **FanPoints**      | A reward-points system distributed by player role (defender, midfielder, etc.).             |
| **Leaderboard**    | Competition prize pools and reward distribution.                                            |

> Live testnet addresses are listed in [`subgraph/networks.json`](subgraph/networks.json).

---

## 3. Subgraph / Indexer (`subgraph/`)

The subgraph (powered by **The Graph**) reads blockchain events and stores them as
structured, queryable data accessible via **GraphQL**.

It currently indexes the key business events:

- User registrations, deposits, redeems
- Trades (pool-level and token-level), referral & leaderboard rewards
- FanPoints distribution/spending, pack purchases/opens, player & pool creation

This means instead of slowly scanning the blockchain, the backend can ask one
simple question like _"give me all trades after this timestamp"_ and get an
instant answer.

---

## 4. Auth + Sync Backend (`backend/`)

A **Node.js + Express** server. Two main responsibilities:

### a) User Authentication & API

- Uses **Privy** for secure login (wallet + social login).
- Endpoints:
  - `GET  /health` — server health check
  - `GET  /api/me` — fetch the logged-in user's profile (Privy-protected)
  - `POST /api/logout` — log out
  - `POST /api/webhooks/privy` — receives user-created/updated/deleted events from Privy and keeps our user table in sync.

### b) Blockchain Sync Service

[`backend/src/services/subgraphSync.service.js`](backend/src/services/subgraphSync.service.js)

- Runs automatically when the server starts, polling the subgraph **every 10 seconds**.
- Pulls every new event (deposits, trades, rewards, packs, etc.) and stores the
  raw data in the `tbl_blockchain_raw_events` table.
- **Incremental & safe:** it remembers the last record it saw (by timestamp) and
  only fetches what's new — and a unique key prevents any duplicate rows.

**Databases (MySQL):**

- `fanpick_user` — user accounts (`tbl_users`) and raw blockchain events (`tbl_blockchain_raw_events`).
- `fanpick_football` — game data (players, trades, leaderboards, etc.).

---

## 5. User API (`user-backend 1/`)

The **user-facing API** (internally named `fanplay-api`) — this is the server the
**frontend app** talks to directly. Also **Node.js + Express**, with interactive API
documentation available at **`/api-docs`** (Swagger). All routes live under `/api/v1`.

It does two kinds of work:

### a) Read screens (data from MySQL)

Powers every screen in the app by reading from the two databases:

- **Home** — scheduled matches, weekly leaderboard, player packs, trade history, hot players, player charts
- **Market** — market stats, player listings, market analytics
- **Portfolio** — holdings, portfolio stats, performance
- **Watchlist** — add / remove / list followed players
- **Activity** — a user's trades and overall activity feed
- **Profile** — view & edit profile (photo, name, bio, email, location, twitter)

### b) On-chain wallet actions (smart accounts)

Sends real blockchain transactions **on the user's behalf** using account-abstraction
smart wallets (Biconomy / viem / permissionless), so users don't manage gas or keys:

- `buy` / `sell` player tokens
- `deposit-bnb`, `buy-pickx`, `withdraw`
- `buy-packs`, `open-packs`
- `claim-referral`

> Database table definitions and migrations for this service are documented in
> [`user-backend 1/database/README.md`](user-backend%201/database/README.md).

---

## 6. Tech Stack

| Area           | Technology                                                  |
| -------------- | ----------------------------------------------------------- |
| Blockchain     | Solidity, Hardhat, BNB Smart Chain (Testnet)                |
| Indexing       | The Graph (Subgraph, AssemblyScript, GraphQL)               |
| Backends       | Node.js, Express                                            |
| Database       | MySQL                                                       |
| Auth           | Privy                                                       |
| Smart wallets  | Biconomy (account abstraction), viem, permissionless        |
| API docs       | Swagger (`/api-docs` on the User API)                       |
| Libraries      | ethers.js, axios, mysql2, svix (webhook verification)       |

---

## 7. Running the Project (for developers)

> Requires Node.js, MySQL, and a `.env` file with the connection settings & API keys.

**Auth + Sync Backend:**

```bash
cd backend
npm install
npm run dev      # development (auto-reload)
# or
npm start        # production
```

The server starts on `http://localhost:3000` and the sync service begins automatically.

**User API:**

```bash
cd "user-backend 1"
npm install
npm run dev      # or: npm start
```

Once running, the interactive API docs are available at `http://localhost:<API_PORT>/api-docs`.

**Subgraph (when contracts change):**

```bash
cd subgraph
npm install
npm run codegen   # generate types
npm run build     # build
npm run deploy    # deploy to The Graph
```

**Required environment variables (backend `.env`):**

```
DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_MAIN_NAME
SUBGRAPH_URL, GRAPH_API_KEY
PRIVY_APP_ID, PRIVY_APP_SECRET, PRIVY_VERIFICATION_KEY, PRIVY_WEBHOOK_SECRET
PORT (optional, defaults to 3000)
```

---

## 8. Current Status

- ✅ Smart contracts deployed and working on **BSC Testnet**.
- ✅ Deposit and withdraw flows working end-to-end.
- ✅ Subgraph indexing all core events.
- ✅ Auth + Sync backend live with user auth, Privy webhooks, and the 10-second blockchain sync.
- ✅ User API live — frontend screens (home, market, portfolio, etc.) and on-chain wallet actions, with Swagger docs.
- 🔜 Mainnet deployment (testnet keys are for testing only and will not be reused).

---

_This is a testnet build for development and demonstration. All on-chain addresses
and keys used here are for the BSC test network only._
