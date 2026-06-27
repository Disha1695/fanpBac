-- =====================================================================
-- fanpick_user.tbl_users  (TARGET schema, includes profile + watchlist)
-- Reflects the state AFTER migration 001_alter_tbl_users.sql.
-- `watchlist` is a JSON array of playerId values, e.g. [10, 7, 21].
-- NOTE: the wallet address column is `system_account` (not `smart_account`).
-- =====================================================================
CREATE TABLE `tbl_users` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `usercode` varchar(50) DEFAULT NULL COMMENT 'six digit unique alpha numeric code',
  `label` varchar(50) DEFAULT NULL,
  `photo` varchar(2000) DEFAULT NULL COMMENT 'profile photo URL / key',
  `name` varchar(150) DEFAULT NULL COMMENT 'display name',
  `bio` varchar(1000) DEFAULT NULL COMMENT 'short bio',
  `email` varchar(255) DEFAULT NULL COMMENT 'contact email',
  `location` varchar(255) DEFAULT NULL COMMENT 'city, country',
  `twitter` varchar(255) DEFAULT NULL COMMENT 'twitter / X handle',
  `watchlist` json DEFAULT NULL COMMENT 'JSON array of playerId values',
  `privy_id` varchar(300) DEFAULT NULL,
  `system_account` varchar(256) DEFAULT NULL,
  `acc_priv_key` varchar(500) DEFAULT NULL,
  `isBlocked` tinyint NOT NULL DEFAULT '0',
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_privy_id` (`privy_id`)
);
