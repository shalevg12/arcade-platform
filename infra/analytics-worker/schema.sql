-- Cloudflare D1 schema. One row per event; no IP address, no personal data.
CREATE TABLE IF NOT EXISTS events (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  ts    INTEGER NOT NULL,           -- unix seconds, set by the worker
  brand TEXT    NOT NULL,
  game  TEXT    NOT NULL,
  type  TEXT    NOT NULL,
  did   TEXT    NOT NULL,           -- anonymous random device id
  sid   TEXT    NOT NULL,           -- anonymous random session id
  ms    INTEGER,                    -- visible time (session_end) or ad watch time
  spot  TEXT                        -- which commercial, for ad events
);
CREATE INDEX IF NOT EXISTS idx_events_brand_ts ON events (brand, ts);
