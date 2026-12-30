-- Mobile app enquiries: preserve the legacy PHP table and column names.
CREATE TABLE IF NOT EXISTS app_data (
  id int unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name varchar(255) NOT NULL,
  email varchar(254) NOT NULL,
  phone varchar(40) NOT NULL,
  vehicle_identification varchar(255) NOT NULL,
  instructions text NOT NULL,
  date_time datetime NOT NULL DEFAULT (UTC_TIMESTAMP()),
  INDEX app_data_date_time_idx (date_time DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;
