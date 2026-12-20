CREATE EXTENSION IF NOT EXISTS btree_gist;

DROP TABLE day_shares;
DROP TABLE day_closings;

CREATE TABLE closings (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id),
  period_start   DATE NOT NULL,
  period_end     DATE NOT NULL,
  total_cents    INTEGER NOT NULL CHECK (total_cents >= 0),
  closed_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_by      UUID REFERENCES managers(id),
  CHECK (period_end >= period_start),
  EXCLUDE USING gist (restaurant_id WITH =, daterange(period_start, period_end, '[]') WITH &&)
);

CREATE TABLE closing_shares (
  closing_id    UUID NOT NULL REFERENCES closings(id),
  member_id     UUID NOT NULL REFERENCES team_members(id),
  amount_cents  INTEGER NOT NULL CHECK (amount_cents >= 0),
  PRIMARY KEY (closing_id, member_id)
);
