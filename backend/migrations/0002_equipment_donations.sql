CREATE TABLE equipment_donations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  condition TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  description TEXT NOT NULL,
  search_text TEXT NOT NULL,
  contact TEXT NOT NULL,
  photo TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'donated', 'archived')),
  reserved_for TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX equipment_donations_by_owner ON equipment_donations(user_id, created_at DESC);
CREATE INDEX equipment_donations_by_status ON equipment_donations(status, created_at DESC);
CREATE INDEX equipment_donations_by_recipient ON equipment_donations(reserved_for);

CREATE TABLE equipment_interests (
  donation_id TEXT NOT NULL REFERENCES equipment_donations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (donation_id, user_id)
);
CREATE INDEX equipment_interests_by_requester ON equipment_interests(user_id, created_at DESC);

CREATE TRIGGER release_equipment_reservation
AFTER UPDATE OF reserved_for ON equipment_donations
WHEN NEW.status = 'reserved' AND NEW.reserved_for IS NULL
BEGIN
  UPDATE equipment_donations SET status = 'available' WHERE id = NEW.id;
END;
