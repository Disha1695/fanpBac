-- =====================================================================
-- tbl_wallet_transactions  (NEW)
-- Records deposits and withdrawals for a user's wallet. Used by
-- getAllActivity ("all deposits" + "all withdrawals") and by the
-- portfolio performance summary (total deposits / total withdrawals).
-- `userId` is the user's smart/system account address.
-- =====================================================================
CREATE TABLE `tbl_wallet_transactions` (
  `id`         bigint         NOT NULL AUTO_INCREMENT,
  `userId`     varchar(256)   NOT NULL               COMMENT 'smart/system account address',
  `type`       varchar(12)    NOT NULL               COMMENT 'deposit | withdraw',
  `amount`     decimal(38,8)  NOT NULL DEFAULT '0.00000000',
  `token`      varchar(256)   DEFAULT NULL           COMMENT 'token contract address (e.g. USDT)',
  `toAddress`  varchar(256)   DEFAULT NULL,
  `fromAddress`varchar(256)   DEFAULT NULL,
  `txHash`     varchar(600)   DEFAULT NULL,
  `status`     varchar(20)    NOT NULL DEFAULT 'completed' COMMENT 'pending | completed | failed',
  `createdAt`  datetime       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`userId`),
  KEY `idx_type` (`type`)
);
