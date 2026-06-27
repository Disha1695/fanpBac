CREATE TABLE `tbl_leaderboards` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `startTime` varchar(50) NOT NULL,
  `endTime` varchar(50) NOT NULL,
  `prizePool` double NOT NULL DEFAULT '0',
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `contract_address` varchar(256) DEFAULT NULL,
  PRIMARY KEY (`id`)
);
