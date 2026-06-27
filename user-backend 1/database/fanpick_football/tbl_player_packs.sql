-- =====================================================================
-- tbl_player_packs  (NEW)
-- A "Player Pack" is a curated bundle of football players that a user can
-- buy from the marketplace. Each pack contains 4 players (see UI: "Player
-- Packs (4 Players)"). `player_ids` stores the playerId values that map to
-- tbl_contract_players.playerId.
-- Lives in the fanpick_football DB so it can join player data directly.
-- =====================================================================
CREATE TABLE `tbl_player_packs` (
  `id`              bigint        NOT NULL AUTO_INCREMENT,
  `pack_name`       varchar(150)  NOT NULL                       COMMENT 'e.g. Rising Stars Pack, Elite Talent Pack',
  `description`     varchar(500)  DEFAULT NULL,
  `rarity`          varchar(50)   NOT NULL DEFAULT 'Mixed Rarity' COMMENT 'Mixed Rarity | High Potential | etc',
  `pack_type`       varchar(50)   DEFAULT NULL                   COMMENT 'optional grouping/category',
  `price`           double        NOT NULL DEFAULT '0'           COMMENT 'price in FP coins',
  `players_count`   int           NOT NULL DEFAULT '4'           COMMENT 'players contained in the pack',
  `player_ids`      json          NOT NULL                       COMMENT 'JSON array of playerId values (tbl_contract_players.playerId)',
  `total_quantity`  int           NOT NULL DEFAULT '0'           COMMENT 'total packs minted',
  `sold_quantity`   int           NOT NULL DEFAULT '0'           COMMENT 'packs already sold',
  `image_key`       varchar(2000) DEFAULT NULL,
  `isSold`          tinyint       NOT NULL DEFAULT '0'           COMMENT '1 = fully sold out / unavailable',
  `isActive`        tinyint       NOT NULL DEFAULT '1',
  `createdAt`       datetime      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt`       datetime      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_isSold` (`isSold`),
  KEY `idx_isActive` (`isActive`)
);
