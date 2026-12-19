"""Run the real schema and report queries (D1 is SQLite) against sample events."""
import re, sqlite3, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent / 'infra' / 'analytics-worker'
db = sqlite3.connect(':memory:')
db.executescript((root / 'schema.sql').read_text())
src = (root / 'worker.js').read_text()
report = re.search(r'REPORT_SQL = `(.*?)`', src, re.S).group(1)
session = re.search(r'SESSION_SQL = `(.*?)`', src, re.S).group(1)
level = re.search(r'LEVEL_SQL = `(.*?)`', src, re.S).group(1)
now = 1_800_000_000
rows = [  # ts, brand, game, type, did, sid, ms
  (now, 'gabay', 'flappy', 'visit', 'd1', 's1', None),
  (now, 'gabay', 'flappy', 'game_start', 'd1', 's1', None),
  (now, 'gabay', 'flappy', 'game_over', 'd1', 's1', None),
  (now, 'gabay', 'flappy', 'game_start', 'd1', 's1', None),
  (now, 'gabay', 'flappy', 'ad_view', 'd1', 's1', None),
  (now, 'gabay', 'flappy', 'ad_skip', 'd1', 's1', 4000),
  (now, 'gabay', 'flappy', 'session_end', 'd1', 's1', 30000),
  (now, 'gabay', 'flappy', 'session_end', 'd1', 's1', 90000),   # same session reported again, longer
  (now, 'gabay', 'flappy', 'visit', 'd2', 's2', None),
  (now, 'gabay', 'flappy', 'session_end', 'd2', 's2', 10000),
  (now, 'gabay', 'battle', 'visit', 'd2', 's3', None),
]
db.executemany('INSERT INTO events (ts,brand,game,type,did,sid,ms) VALUES (?,?,?,?,?,?,?)', rows)
cols = lambda c: [d[0] for d in c.description]
c = db.execute(report, (0,)); r = [dict(zip(cols(c), x)) for x in c.fetchall()]
flappy = next(x for x in r if x['game'] == 'flappy')
assert flappy['sessions'] == 2 and flappy['players'] == 2, flappy
assert flappy['plays_started'] == 2 and flappy['plays_finished'] == 1, flappy
assert flappy['ad_views'] == 1 and flappy['ad_skips'] == 1, flappy
c = db.execute(session, (0,)); s = {x[1]: x for x in c.fetchall()}
assert s['flappy'][2] == 50, s  # avg of 90s and 10s, using the longest report per session
db.executemany('INSERT INTO events (ts,brand,game,type,did,sid,spot) VALUES (?,?,?,?,?,?,?)', [
  (now, 'gabay', 'chess', 'level_done', 'd1', 's1', 'l1'), (now, 'gabay', 'chess', 'level_done', 'd1', 's1', 'l2'),
  (now, 'gabay', 'chess', 'level_done', 'd2', 's2', 'l1'), (now, 'gabay', 'chess', 'level_done', 'd2', 's9', 'l1'),
  (now, 'gabay', 'chess', 'game_start', 'd3', 's3', 'l1')])
c = db.execute(level, (0,)); lv = {x[2]: x for x in c.fetchall()}
assert lv['l1'][3] == 2 and lv['l1'][4] == 3 and lv['l2'][3] == 1 and len(lv) == 2, lv  # 2 players solved level 1 (one twice)
print('report SQL ok')
