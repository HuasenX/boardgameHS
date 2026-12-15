CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  iterations INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sessions_expiry ON sessions(expires_at);
--> statement-breakpoint

CREATE TABLE rate_limits (
  bucket TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX rate_limits_expiry ON rate_limits(expires_at);
--> statement-breakpoint

CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  host_id INTEGER NOT NULL REFERENCES users(id),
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
--> statement-breakpoint
CREATE INDEX rooms_host ON rooms(host_id,created_at);
--> statement-breakpoint
CREATE INDEX rooms_guest ON rooms(guest_id,created_at);
--> statement-breakpoint
CREATE INDEX rooms_lobby ON rooms(status,private,expires_at);
--> statement-breakpoint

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
