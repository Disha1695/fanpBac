CREATE TABLE `tbl_contract_players` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `playerId` bigint NOT NULL DEFAULT '0',
  `player_name` varchar(50) NOT NULL,
  `player_symbol` varchar(20) NOT NULL,
  `basePrice` double(10,8) NOT NULL DEFAULT '0.00000000',
  `maxMultiplier` int NOT NULL DEFAULT '0',
  `referenceShares` bigint NOT NULL DEFAULT '0',
  `ipoStart` varchar(50) NOT NULL,
  `ipoEnd` varchar(50) NOT NULL,
  `ipoCap_` bigint NOT NULL DEFAULT '0',
  `contract_address` varchar(256) NOT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `playerId` (`playerId`)
);
