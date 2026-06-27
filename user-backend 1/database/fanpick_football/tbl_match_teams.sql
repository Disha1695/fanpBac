CREATE TABLE `tbl_match_teams` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `match_key` varchar(100) NOT NULL,
  `team_a_key` varchar(500) NOT NULL,
  `team_a_name` varchar(500) NOT NULL,
  `team_a_short_name` varchar(500) NOT NULL,
  `team_b_key` varchar(500) NOT NULL,
  `team_b_name` varchar(500) NOT NULL,
  `team_b_short_name` varchar(500) NOT NULL,
  `match_status` varchar(500) NOT NULL,
  `match_status_overview` varchar(500) NOT NULL,
  `data_review_checkpoint` varchar(2000) NOT NULL,
  `update_datetime` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `match_expire_datetime` datetime DEFAULT NULL,
  `sport_type` varchar(50) NOT NULL DEFAULT 'FOOTBALL',
  PRIMARY KEY (`id`),
  UNIQUE KEY `match_key` (`match_key`,`sport_type`)
);
