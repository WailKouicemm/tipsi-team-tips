CREATE TABLE restaurants (
  id        UUID PRIMARY KEY,
  slug      TEXT NOT NULL UNIQUE,
  name      TEXT NOT NULL,
  timezone  TEXT NOT NULL DEFAULT 'Europe/Paris'
);

CREATE TABLE team_members (
  id             UUID PRIMARY KEY,
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id),
  display_name   TEXT NOT NULL,
  active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE shifts (
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id),
  member_id      UUID NOT NULL REFERENCES team_members(id),
  business_date  DATE NOT NULL,
  PRIMARY KEY (member_id, business_date)
);
