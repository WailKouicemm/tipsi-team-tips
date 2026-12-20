CREATE TABLE day_closings (
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id),
  business_date  DATE NOT NULL,
  total_cents    INTEGER NOT NULL CHECK (total_cents >= 0),
  closed_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_by      UUID REFERENCES managers(id),
  PRIMARY KEY (restaurant_id, business_date)
);

CREATE TABLE day_shares (
  restaurant_id  UUID NOT NULL,
  business_date  DATE NOT NULL,
  member_id      UUID NOT NULL REFERENCES team_members(id),
  amount_cents   INTEGER NOT NULL CHECK (amount_cents >= 0),
  PRIMARY KEY (restaurant_id, business_date, member_id),
  FOREIGN KEY (restaurant_id, business_date) REFERENCES day_closings(restaurant_id, business_date)
);
