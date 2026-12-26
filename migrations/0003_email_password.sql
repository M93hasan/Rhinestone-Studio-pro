ALTER TABLE user_sessions ADD COLUMN auth_method TEXT NOT NULL DEFAULT 'google' CHECK (auth_method IN ('google','password'));
CREATE TABLE IF NOT EXISTS password_credentials (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  salt_hex TEXT NOT NULL,
  password_hash_hex TEXT NOT NULL,
  algorithm TEXT NOT NULL CHECK (algorithm='scrypt'),
  cost_n INTEGER NOT NULL,
  cost_r INTEGER NOT NULL,
  cost_p INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
