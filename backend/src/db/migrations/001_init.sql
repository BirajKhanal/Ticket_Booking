CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  venue TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ticket_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events (id),
  code TEXT NOT NULL CHECK (code IN ('VIP', 'FRONT_ROW', 'GA')),
  name TEXT NOT NULL,
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  total_quantity INTEGER NOT NULL CHECK (total_quantity >= 0),
  available_quantity INTEGER NOT NULL,
  -- Last line of defense against overselling, even if application code is wrong.
  CONSTRAINT available_quantity_in_range CHECK (available_quantity BETWEEN 0 AND total_quantity),
  UNIQUE (event_id, code)
);

CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events (id),
  user_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'FAILED', 'EXPIRED')),
  total NUMERIC(10, 2) NOT NULL CHECK (total >= 0),
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  failure_reason TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Concurrent retries with the same key collapse into a single booking.
  UNIQUE (user_id, idempotency_key)
);

CREATE TABLE booking_items (
  booking_id UUID NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  tier_id UUID NOT NULL REFERENCES ticket_tiers (id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  PRIMARY KEY (booking_id, tier_id)
);

CREATE INDEX bookings_user_created_idx ON bookings (user_id, created_at DESC);

CREATE INDEX bookings_pending_expiry_idx ON bookings (expires_at) WHERE status = 'PENDING';

CREATE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER bookings_set_updated_at
BEFORE UPDATE ON bookings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
