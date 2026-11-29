ALTER TABLE users ADD COLUMN email_verified_at TEXT;
CREATE UNIQUE INDEX users_verified_email_unique ON users(email)
    WHERE email IS NOT NULL AND email_verified_at IS NOT NULL;

CREATE TABLE registration_settings (
    singleton INTEGER PRIMARY KEY CHECK(singleton=1),
    quota INTEGER NOT NULL CHECK(quota >= 0)
);
CREATE TABLE email_codes (
    id TEXT PRIMARY KEY,
    purpose TEXT NOT NULL CHECK(purpose IN ('register','verify_email','password_reset')),
    email TEXT NOT NULL COLLATE NOCASE,
    user_id TEXT REFERENCES users(id),
    mac TEXT NOT NULL,
    issued_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    consumed INTEGER NOT NULL DEFAULT 0,
    CHECK((purpose='register') = (user_id IS NULL))
);
CREATE INDEX email_codes_target ON email_codes(purpose,email,user_id,consumed);
CREATE INDEX email_codes_expiry ON email_codes(expires_at);

-- Throttle recovery requests for eligible and unknown addresses identically.
CREATE TABLE email_send_requests(email TEXT NOT NULL COLLATE NOCASE, purpose TEXT NOT NULL, requested_at INTEGER NOT NULL);
CREATE INDEX email_send_address ON email_send_requests(email,requested_at);
CREATE INDEX email_send_time ON email_send_requests(requested_at);
