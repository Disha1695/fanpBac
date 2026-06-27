CREATE TABLE `tbl_team_images` (
  `team_key` varchar(500) NOT NULL,
  `team_image_key` varchar(2000) DEFAULT NULL,
  `update_date` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`team_key`)
);
