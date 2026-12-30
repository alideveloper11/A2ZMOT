CREATE TABLE IF NOT EXISTS users (
  id char(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  username varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE
    CHECK (REGEXP_LIKE(username, '^[a-zA-Z0-9_.-]{3,64}$', 'c')),
  password_hash varchar(168) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
    CHECK (REGEXP_LIKE(password_hash, '^scrypt[$][a-f0-9]{32}[$][a-f0-9]{128}$', 'c')),
  is_active boolean NOT NULL DEFAULT true CHECK (is_active IN (0, 1)),
  created_at datetime(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  updated_at datetime(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3))
) ENGINE=InnoDB;
