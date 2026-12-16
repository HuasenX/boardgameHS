-- NULL capacity retains the original two-seat rules (including reversed host seats).
ALTER TABLE rooms ADD COLUMN capacity INTEGER CHECK(capacity BETWEEN 2 AND 4);
--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN guest2_id INTEGER REFERENCES users(id);
--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN guest3_id INTEGER REFERENCES users(id);
--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN bot_mask INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX rooms_guest2 ON rooms(guest2_id,created_at) WHERE guest2_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX rooms_guest3 ON rooms(guest3_id,created_at) WHERE guest3_id IS NOT NULL;
