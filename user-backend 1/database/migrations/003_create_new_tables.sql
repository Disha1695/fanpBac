-- =====================================================================
-- Migration 003 : create the new marketplace / activity tables
-- Run against the `fanpick_football` database.
-- (Full table definitions also live as standalone files under
--  database/fanpick_football/.)
-- =====================================================================
SOURCE database/fanpick_football/tbl_player_packs.sql;
SOURCE database/fanpick_football/tbl_pack_purchases.sql;
SOURCE database/fanpick_football/tbl_wallet_transactions.sql;
-- If your client does not support SOURCE, run the three files above manually.
