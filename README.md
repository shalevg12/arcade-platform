# Arcade Platform

Mobile web games that entertain people while they wait (barbershop chair, restaurant table, queue), branded per business.
Static HTML/JS only: no server, no build dependencies, free to host on GitHub Pages.

## Layout

| Path | What |
| --- | --- |
| `games/portal` | The page the printed QR opens; lists the games |
| `games/battle`, `flappy`, `runner`, `racing` | The four games (imported unchanged apart from two analytics calls each) |
| `games/backgammon`, `games/chess` | Shesh-besh and the mate puzzles, written for this platform (no commercials) |
| `core/hero.js` | The character the player picked, shared by flappy, runner and racing (battle picks an opponent, so it stays separate) |
| `core/faces/` | Avi and Koko face photos, loaded once and cached for every game |
| `core/arcade.css` | Shared overrides for all pages |
| `core/analytics.js` | Privacy-light usage events (visit, game_start, game_over, level_done, ad_view, ad_skip, remove_ads_click, session_end) |
| `core/ads/` | Shared in-game commercials; `python3 core/ads/build.py` regenerates `ads.js` from `src/` |
| `brands/<id>/brand.json` | One file per business: base URL, analytics endpoint, theme colours, text replacements, asset overlay |
| `infra/analytics-worker/` | Cloudflare Worker + D1 collector and report endpoint |
| `scripts/build.mjs` | Builds `dist/<brand>/`, rewrites old URLs, removes the CDN dependency, injects analytics |

## Commercials

At most one commercial every 3 minutes across all games on the site (it was every 2 game-overs per game, which in Flappy meant roughly every 30 seconds).
The "remove ads" joke appears once per device, inside the first commercial only.

## Commands

```sh
npm test            # build checks, collector tests, report SQL on SQLite
npm run build       # dist/<brand>/ for every brand
npm run test:e2e    # real-browser smoke test (Python Playwright + Chrome)
```

## Turning on measurement (free)

**From a phone (no computer needed):** in Cloudflare create an API token with Account permissions *Workers Scripts: Edit*, *D1: Edit*, *Account Settings: Read*. In GitHub add three repository secrets (Settings > Secrets and variables > Actions): `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `STATS_REPORT_TOKEN` (a long password you choose). Then Actions > *Set up analytics* > Run workflow. The run summary shows the worker address.

**From a computer:** `bash scripts/setup-analytics.sh` (creates the database, publishes the collector, sets the report password, prints the worker address). Safe to run again.
2. Commit the updated `infra/analytics-worker/wrangler.toml` (it now holds your database id, which is not a secret).
3. (the script does the rest of the Cloudflare side)
4. Put the worker address (`https://<name>.<account>.workers.dev/e`) in `brands/gabay/brand.json` under `analytics.endpoint`, push.
5. Read numbers: `STATS_URL=https://<worker> STATS_TOKEN=... node scripts/report.mjs 14`

Privacy: no cookies, no IP address stored, no name or phone. Each browser gets a random anonymous id so unique players can be counted.
Do Not Track and Global Privacy Control switch it off. Add a one-line notice to the portal footer.

Free-tier headroom (Cloudflare D1: 100,000 rows written per day): about 5 events per visit, so roughly 20,000 visits a day.
A free-tier overrun makes writes fail until midnight UTC; it never blocks a game.

## Adding a business (white-label)

Today a brand can change: base URL, analytics endpoint, theme colour variables (`theme`), arbitrary text replacements (`replace`), and any file per game (`brands/<id>/assets/<game>/...`).
Game copy and characters are still barbershop-specific inside the game code (Avi and Koko, hair jokes). Making them data-driven (a `copy.json` per brand) is the next milestone and should be done one game at a time with QA.

## Migration from the five old repos (do not break the printed QR)

1. Create the new repo, push this one, enable Pages (Settings, Pages, Source: GitHub Actions).
2. Check every game on the new URL on a phone.
3. Replace `index.html` in the old `barberPortal` repo with a redirect to the new portal, so the printed QR keeps working.
4. Later, buy a domain and point the QR at it, so hosting can move without reprinting.


## Weekly leaderboard

`core/board.js` (injected by the build). After a round the result screen gets a "publish" button; nothing opens by
itself. If the score would make the top 10 the button says so. The first publish asks for a nickname, later ones are one
tap. Every game has a trophy button (`data-board="<game>"`) and the portal has one at the top. Battle ranks the week's
wins on that phone. The week starts Sunday 00:00 Israel time. Only a nickname, the barber and the score are stored,
with an anonymous random id per phone. The result view shows how much is missing to overtake the player just above.

To remove a rude nickname: open `<worker>/top?brand=gabay&game=flappy`, note the `id`, then open
`<worker>/hide?token=<STATS_REPORT_TOKEN>&id=<id>`.

Changes to `infra/analytics-worker/` on main deploy themselves (the **Set up analytics** workflow runs on push; it can also be run by hand).


## Shesh-besh (games/backgammon)

Standard backgammon rules, no doubling cube, fair dice (`crypto.getRandomValues`). You play as your barber; the other
barber is the opponent. `assets/engine.js` holds the rules (no DOM, tested in `tests/backgammon.test.mjs`, including
300 random full games), `assets/ai.js` the barber's choices (scores every end position: race, safety, points, primes,
hits), `assets/table.js` the board.

Played sideways: the classic landscape board, header across the top. On a phone held upright the whole page is turned
a quarter (`html.rot`), so it reads straight once the phone is turned, even with rotation lock on; fixed layers (end
card, weekly table) turn with it. Dice land on the board: yours on the right half, the barber's on the left, with
undo and done beside your dice. A tap moves a checker by the higher die it can use, else the lower, else nothing;
dragging lights up every legal target (including both dice on one checker). Weekly table: 1 point a win, 2 for mars.


## Chess: mate puzzles (games/chess)

A 4x4 board with a few pieces: find the mate in 1, 2 or 3. You play white; the other barber defends and bets you can't
find it. 50 puzzles in `assets/puzzles.json`, ordered by difficulty (15 mate-in-1, 25 mate-in-2, 10 mate-in-3).

- `assets/engine.js`: the rules (no DOM). Pawns step one square, capture diagonally and must promote on the last rank;
  no castling, no en passant, no double step. Also the exhaustive mate search used by the generator and the game.
- `scripts/chess-puzzles.mjs`: seeded generator (`node scripts/chess-puzzles.mjs --seed 4417`). It keeps a position only
  if it is legal, has no shorter mate, and exactly one first move wins. `tests/chess.test.mjs` re-checks every puzzle
  and that the generator reproduces the file.
- `assets/pieces.js`: our own 3D-looking SVG pieces in the classic Staunton pattern (public domain).
- `assets/game.js`: level map with a "continue where you stopped" card, the puzzle screen (tools at the bottom, in
  thumb reach) and the solved sheet. A move that no longer mates still gets the barber's answer; only undo takes it
  back. Hints come in two steps (the piece, then the square). Stars: 3, minus 1 for a hint, minus 1 for a wrong move.
- Progress is saved in `localStorage` (`arcade:chess`) after every move, so a customer called to the chair finds the
  puzzle as it was. `#l17` in the address opens level 17 (if unlocked); the back gesture returns to the map.
- Analytics: `game_start` when a level starts, `level_done` (spot = `l<id>`) when it is solved. The report prints how
  many different players solved each level, which shows how far people get.

## Screens in Figma (scripts/figma-snap.mjs)

Freezes a page of the local build at phone size (390x844) into one self-contained HTML file plus a PNG, for Figma's
`html_to_figma` import (capture with `cssSelector: body`). Stylesheets are inlined with the phone's `@media` rules
resolved, `vh`/`vw` become px, fixed elements become absolute, canvases and images become data URIs, scripts are removed,
and the shared commercials are blocked so they never cover a screen.

```sh
npm run build && (cd dist/gabay && python3 -m http.server 8765) &
node scripts/figma-snap.mjs --all            # every screen listed in SCREENS, into snaps/ (git-ignored)
W=844 H=390 node scripts/figma-snap.mjs http://localhost:8765/backgammon/ snaps/bg.html
```

Needs Playwright with Chromium, which is deliberately not a project dependency (install it globally; the cloud dev
container has it). Add a screen by adding a line to `SCREENS`: name, path, JS to run after load (e.g. a click), and
optional width, height and wait.
