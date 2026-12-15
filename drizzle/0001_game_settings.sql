ALTER TABLE rooms ADD COLUMN host_seat INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN optional_cards INTEGER NOT NULL DEFAULT 0;
