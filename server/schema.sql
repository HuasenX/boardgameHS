CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  iterations INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE rate_limits (
  bucket TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX rate_limits_expiry ON rate_limits(expires_at);

CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  host_id INTEGER NOT NULL REFERENCES users(id),
  host_seat INTEGER NOT NULL DEFAULT 0,
  optional_cards INTEGER NOT NULL DEFAULT 0,
  civil_war INTEGER NOT NULL DEFAULT 0,
  capacity INTEGER CHECK(capacity BETWEEN 2 AND 4),
  guest2_id INTEGER REFERENCES users(id),
  guest3_id INTEGER REFERENCES users(id),
  bot_mask INTEGER NOT NULL DEFAULT 0,
  guest_id INTEGER REFERENCES users(id),
  ai INTEGER NOT NULL,
  private INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('waiting','playing','finished')),
  version INTEGER NOT NULL,
  revision TEXT NOT NULL,
  state TEXT,
  result TEXT,
  CHECK (host_id <> guest_id)
);
CREATE INDEX rooms_host ON rooms(host_id,created_at);
CREATE INDEX rooms_guest ON rooms(guest_id,created_at);
CREATE INDEX rooms_guest2 ON rooms(guest2_id,created_at) WHERE guest2_id IS NOT NULL;
CREATE INDEX rooms_guest3 ON rooms(guest3_id,created_at) WHERE guest3_id IS NOT NULL;
CREATE INDEX rooms_lobby ON rooms(status,private,expires_at);

-- Server-only snapshots. A human command and its immediate bot response commit together.
CREATE TABLE room_events (
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  actor_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  command TEXT NOT NULL,
  state TEXT,
  PRIMARY KEY(room_id,version)
);
