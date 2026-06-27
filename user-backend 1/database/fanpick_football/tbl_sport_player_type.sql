CREATE TABLE `tbl_sport_player_type` (
  `id` bigint NOT NULL DEFAULT '0',
  `player_type_name` varchar(100) NOT NULL,
  `player_type_name_short` varchar(100) NOT NULL,
  `sport_type` varchar(100) NOT NULL,
  `min_players` int NOT NULL,
  `max_players` int NOT NULL,
  `player_type_image_key` varchar(1000) NOT NULL,
  PRIMARY KEY (`id`)
);
