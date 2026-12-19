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
  spot  TEXT                        -- which commercial (ad events) or which level (level_done)
);
CREATE INDEX IF NOT EXISTS idx_events_brand_ts ON events (brand, ts);

-- Weekly leaderboard. One row per device per game per week (best score kept). Nickname only, no personal data.
CREATE TABLE IF NOT EXISTS scores (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  week   TEXT    NOT NULL,          -- date of the Sunday the week started (Israel time), e.g. 2026-12-13
  brand  TEXT    NOT NULL,
  game   TEXT    NOT NULL,
  bid    TEXT    NOT NULL,          -- anonymous random board id kept on the phone
  nick   TEXT    NOT NULL,
  hero   TEXT    NOT NULL,
  score  INTEGER NOT NULL,
  ts     INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0, -- set by the owner to remove a rude nickname
  UNIQUE (week, brand, game, bid)
);
CREATE INDEX IF NOT EXISTS idx_scores_board ON scores (week, brand, game, hidden, score);
