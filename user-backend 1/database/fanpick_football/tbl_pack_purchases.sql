-- =====================================================================
-- tbl_pack_purchases  (NEW)
-- Records each time a user buys a player pack and whether they have
-- opened it. Used by getAllActivity ("all buy packs" + "all open packs").
-- `userId` is the user's smart/system account address (same convention as
-- tbl_player_trades.userId).
-- =====================================================================
CREATE TABLE `tbl_pack_purchases` (
  `id`         bigint         NOT NULL AUTO_INCREMENT,
  `userId`     varchar(256)   NOT NULL                COMMENT 'buyer smart/system account address',
  `pack_id`    bigint         NOT NULL                COMMENT 'FK -> tbl_player_packs.id',
  `price`      double         NOT NULL DEFAULT '0'    COMMENT 'price paid in FP coins',
  `quantity`   int            NOT NULL DEFAULT '1',
  `txHash`     varchar(600)   DEFAULT NULL,
  `isOpened`   tinyint        NOT NULL DEFAULT '0'    COMMENT '1 = pack has been opened',
  `openedAt`   datetime       DEFAULT NULL,
  `createdAt`  datetime       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`userId`),
  KEY `idx_pack` (`pack_id`),
  KEY `idx_opened` (`isOpened`)
);
