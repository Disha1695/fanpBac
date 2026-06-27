# FanPick — Database Schemas

This folder documents every table the backend talks to, split by the two MySQL
databases the app connects to:

| Database          | Purpose                                              |
|-------------------|------------------------------------------------------|
| `fanpick_football`| Players, matches, leaderboards, trades, packs, wallet activity |
| `fanpick_user`    | User accounts, profiles, watchlists                  |

```
database/
├── fanpick_football/      # one .sql file per table (CREATE TABLE)
│   ├── tbl_contract_players.sql
│   ├── tbl_leaderboards.sql
│   ├── tbl_match_players.sql
│   ├── tbl_match_players_credits.sql
│   ├── tbl_match_teams.sql
│   ├── tbl_player_trades.sql
│   ├── tbl_players.sql
│   ├── tbl_schedule_matches.sql
│   ├── tbl_sport_player_type.sql
│   ├── tbl_team_images.sql
│   ├── tbl_player_packs.sql        # NEW
│   ├── tbl_pack_purchases.sql      # NEW
│   └── tbl_wallet_transactions.sql # NEW
├── fanpick_user/
│   └── tbl_users.sql               # extended with profile + watchlist
└── migrations/
    ├── 001_alter_tbl_users.sql            # add photo,name,bio,email,location,twitter,watchlist
    ├── 002_alter_tbl_contract_players.sql # add jersey_number
    └── 003_create_new_tables.sql          # create the 3 new tables
```

## Applying the changes to an existing database

```bash
# fanpick_user
mysql -h <host> -P 25060 -u doadmin -p fanpick_user   < database/migrations/001_alter_tbl_users.sql

# fanpick_football
mysql -h <host> -P 25060 -u doadmin -p fanpick_football < database/migrations/002_alter_tbl_contract_players.sql
mysql -h <host> -P 25060 -u doadmin -p fanpick_football < database/fanpick_football/tbl_player_packs.sql
mysql -h <host> -P 25060 -u doadmin -p fanpick_football < database/fanpick_football/tbl_pack_purchases.sql
mysql -h <host> -P 25060 -u doadmin -p fanpick_football < database/fanpick_football/tbl_wallet_transactions.sql
```

## Key conventions & assumptions

- **`userId` in football tables** (`tbl_player_trades`, `tbl_pack_purchases`,
  `tbl_wallet_transactions`) is the user's **smart/system account address**
  (`tbl_users.system_account`), stored as a string. This is how a user is tied
  to their on-chain activity across the two databases.
- The wallet address column on `tbl_users` is **`system_account`** — the older
  code referenced `smart_account`/`smartIndex`, which do **not** exist in the
  live schema. All controllers now use `system_account`.
- **Holdings / portfolio** values are derived from `tbl_player_trades`
  (buy/sell rows) rather than a separate holdings table:
  `qty = Σ buy − Σ sell`, `avgPrice = Σ(buy.price·buy.qty)/Σ buy.qty`.
- **Current price** of a player = price of its most recent row in
  `tbl_player_trades`, falling back to `tbl_contract_players.basePrice`.
- **Market cap** ≈ `currentPrice × referenceShares` (from `tbl_contract_players`).
- **Jersey number** is sourced from the new `tbl_contract_players.jersey_number`
  column (migration 002). Until back-filled it is `NULL`, and the API falls
  back to `player_symbol`.
- A **player pack** contains 4 players; `tbl_player_packs.player_ids` is a JSON
  array of `playerId` values that map to `tbl_contract_players.playerId`.
- A user's **watchlist** is a JSON array of `playerId` values on
  `tbl_users.watchlist`.
