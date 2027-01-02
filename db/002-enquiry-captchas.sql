-- Retained for installations that need the legacy captcha table.
CREATE TABLE IF NOT EXISTS enquiry_captchas (
  id char(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  answer integer NOT NULL,
  expires_at datetime(3) NOT NULL,
  INDEX enquiry_captchas_expiry_idx (expires_at)
) ENGINE=InnoDB;
