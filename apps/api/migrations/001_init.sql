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

CREATE TABLE tips (
  id                   UUID PRIMARY KEY,
  restaurant_id        UUID NOT NULL REFERENCES restaurants(id),
  amount_cents         INTEGER NOT NULL CHECK (amount_cents BETWEEN 100 AND 20000),
  currency             CHAR(3) NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  status               TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed')),
  failure_reason       TEXT,
  idempotency_key      TEXT NOT NULL,
  request_hash         TEXT NOT NULL,
  provider_payment_id  TEXT UNIQUE,
  business_date        DATE NOT NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, idempotency_key)
);
CREATE INDEX idx_tips_day ON tips (restaurant_id, business_date);
CREATE INDEX idx_tips_pending ON tips (created_at) WHERE status = 'pending';

CREATE TABLE webhook_events (
  event_id     TEXT PRIMARY KEY,
  type         TEXT NOT NULL,
  tip_id       UUID REFERENCES tips(id),
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE tip_events (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tip_id      UUID NOT NULL REFERENCES tips(id),
  type        TEXT NOT NULL,
  data        JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tip_events_tip ON tip_events (tip_id, id);
