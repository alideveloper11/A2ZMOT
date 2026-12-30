CREATE TABLE IF NOT EXISTS enquiries (
  id char(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  type varchar(16) NOT NULL CHECK (type IN ('contact', 'fleet')),
  source varchar(16) NOT NULL CHECK (source IN ('api', 'website')),
  full_name varchar(150) NOT NULL,
  phone varchar(40) NOT NULL,
  email varchar(254) NOT NULL,
  message text NOT NULL,
  details json NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'IN_PROGRESS', 'CLOSED')),
  created_at datetime(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  INDEX enquiries_created_at_idx (created_at DESC),
  INDEX enquiries_type_status_idx (type, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS enquiry_rate_limits (
  `key` varchar(191) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  attempts integer NOT NULL,
  reset_at datetime(3) NOT NULL,
  INDEX enquiry_rate_limits_reset_idx (reset_at)
) ENGINE=InnoDB;
