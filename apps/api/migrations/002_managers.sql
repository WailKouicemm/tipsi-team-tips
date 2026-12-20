CREATE TABLE managers (
  id             UUID PRIMARY KEY,
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id),
  username       TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
