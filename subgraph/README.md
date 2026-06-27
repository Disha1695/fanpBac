# Fanpick Subgraph

The Graph subgraph for the Fanpick platform on **BNB Chain testnet** (network `chapel`).

## What it indexes

Static data sources (addresses in `subgraph.yaml` / `networks.json`):

| Contract | Address | Key events |
|----------|---------|-----------|
| Factory | `0x5AE0…D47D` | PlayerCreated, LeaderboardCreated, LeaderboardDistributed, packsBought, packOpened |
| UserManagement | `0x5293…efC6` | UserRegistered, DepositRecorded, RedeemRecorded, ReferralRewardAdded, ReferralClaimed, LeaderboardRewarded |
| FanPoints | `0xAb4e…4b77` | Distributed, RoleSpent |
| LiquidityPool | `0xF712…C510` | PoolCreated, Buy, Sell |

Dynamic template (one instance created automatically per `PlayerCreated`):

| Template | Events |
|----------|--------|
| PlayerToken | BuyTokens, SellTokens |

## Entities

`Protocol` (global stats), `User`, `Deposit`, `Redeem`, `ReferralReward`, `Leaderboard`,
`LeaderboardReward`, `FanPointsDistribution`, `FanPointsSpend`, `Player`, `Pool`, `Trade`
(pool-level buy/sell with fees), `PlayerTrade` (token-level buy/sell with source), `PackPurchase`, `PackOpen`.

`Pool` reserves are kept up to date by replaying the contract's buy/sell reserve math.

## File map

| Path | Purpose |
|------|---------|
| `subgraph.yaml` | Manifest: data sources + PlayerToken template |
| `schema.graphql` | Entities = GraphQL API shape |
| `abis/*.json` | Contract ABIs (extracted from `../SolodityCode/artifacts`) |
| `src/helpers.ts` | Shared User/Protocol helpers |
| `src/factory.ts`, `userManagement.ts`, `fanPoints.ts`, `liquidityPool.ts`, `playerToken.ts` | Event handlers per data source |
| `networks.json` | Per-network addresses + startBlock |

## Develop

```bash
npm install
npm run codegen   # generate AssemblyScript types from schema + ABIs
npm run build     # compile mappings to WASM (validates everything)
```

If you change a contract, recompile it in `../SolodityCode`, then re-extract its ABI into `abis/`.

## Deploy

### The Graph Studio (hosted)
```bash
graph auth <DEPLOY_KEY>
graph deploy <SUBGRAPH_SLUG>     # e.g. fanpick — create it on the "chapel" network in Studio first
```

### Local graph-node
```bash
npm run create-local
npm run deploy-local
```

After deploying, `scripts/poll.js <QUERY_URL>` can poll the endpoint while you run the
Hardhat scripts in `../SolodityCode/scripts` to generate on-chain activity.

## Production checklist
- `startBlock` is `112560000` (just before deployment) for fast sync. If you **redeploy**
  the contracts, update both the addresses **and** `startBlock` in `subgraph.yaml` and `networks.json`.
- The contracts are upgradeable proxies — proxy addresses stay stable across upgrades, so the
  subgraph keeps working after a contract upgrade (as long as event signatures don't change).
