-- =====================================================================
-- Migration 002 : add jersey_number to fanpick_football.tbl_contract_players
-- The UI surfaces a jersey number for every player (e.g. "#10 Jersey").
-- There was no dedicated column for it, so we add one here. Existing rows
-- default to NULL until back-filled.
-- Run against the `fanpick_football` database.
-- =====================================================================

ALTER TABLE `tbl_contract_players`
  ADD COLUMN `jersey_number` int DEFAULT NULL COMMENT 'shirt/jersey number shown in UI' AFTER `player_symbol`;
