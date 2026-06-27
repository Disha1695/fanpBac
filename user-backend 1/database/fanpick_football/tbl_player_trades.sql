CREATE TABLE `tbl_player_trades` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `userId` varchar(256) DEFAULT NULL,
  `playerId` bigint NOT NULL DEFAULT '0',
  `tokenAmount` bigint NOT NULL DEFAULT '0',
  `price` decimal(38,8) NOT NULL DEFAULT '0.00000000',
  `type` varchar(5) DEFAULT NULL COMMENT 'buy,sell',
  `txHash` varchar(600) DEFAULT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
);
