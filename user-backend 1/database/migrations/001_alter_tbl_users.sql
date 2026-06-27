-- =====================================================================
-- Migration 001 : extend fanpick_user.tbl_users with profile fields
-- Adds the profile columns required by getMyProfile / editProfile and the
-- watchlist column used by setWhitelisted / getUserWatchlist / removeWatchlist.
--
-- `watchlist` is a JSON array of playerId values, e.g. [10, 7, 21].
-- Run against the `fanpick_user` database.
-- =====================================================================

ALTER TABLE `tbl_users`
  ADD COLUMN `photo`     varchar(2000) DEFAULT NULL  COMMENT 'profile photo URL / key'      AFTER `label`,
  ADD COLUMN `name`      varchar(150)  DEFAULT NULL  COMMENT 'display name'                  AFTER `photo`,
  ADD COLUMN `bio`       varchar(1000) DEFAULT NULL  COMMENT 'short bio'                     AFTER `name`,
  ADD COLUMN `email`     varchar(255)  DEFAULT NULL  COMMENT 'contact email'                 AFTER `bio`,
  ADD COLUMN `location`  varchar(255)  DEFAULT NULL  COMMENT 'city, country'                 AFTER `email`,
  ADD COLUMN `twitter`   varchar(255)  DEFAULT NULL  COMMENT 'twitter / X handle'            AFTER `location`,
  ADD COLUMN `watchlist` json          DEFAULT NULL  COMMENT 'JSON array of playerId values' AFTER `twitter`;

-- Optional: enforce unique emails (uncomment if desired)
-- ALTER TABLE `tbl_users` ADD UNIQUE KEY `uk_email` (`email`);
