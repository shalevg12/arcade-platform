#!/usr/bin/env bash
# One-command setup of the free Cloudflare measurement (Worker + D1 database).
# Run on your own computer, from anywhere in the repo:  bash scripts/setup-analytics.sh
# Needs: Node 20+, a free Cloudflare account (https://dash.cloudflare.com/sign-up). Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/../infra/analytics-worker"
W="npx --yes wrangler"
NAME=arcade-stats

echo "1/5  Signing in to Cloudflare (a browser window opens the first time)..."
$W whoami >/dev/null 2>&1 || $W login

db_id() { $W d1 list --json | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const a=JSON.parse(s);const d=a.find(x=>x.name==='$NAME');process.stdout.write(d?(d.uuid||d.id):'')})"; }

echo "2/5  Creating the database '$NAME' (skipped if it exists)..."
ID="$(db_id)"
if [ -z "$ID" ]; then $W d1 create "$NAME" >/dev/null; ID="$(db_id)"; fi
[ -n "$ID" ] || { echo "Could not find the database id. Run: npx wrangler d1 list"; exit 1; }
node -e "const f='wrangler.toml',fs=require('fs');fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/database_id\s*=\s*\"[^\"]*\"/,'database_id = \"$ID\"'))"

echo "3/5  Creating the table..."
$W d1 execute "$NAME" --remote --file=schema.sql >/dev/null

echo "4/5  Publishing the collector..."
OUT="$($W deploy 2>&1)"; echo "$OUT" | tail -5
URL="$(echo "$OUT" | grep -o 'https://[A-Za-z0-9.-]*\.workers\.dev' | head -1)"
[ -n "$URL" ] || { echo "Could not read the worker address from the output above."; exit 1; }

echo "5/5  Setting the password for the usage report..."
TOKEN="$(node -e "process.stdout.write(require('crypto').randomBytes(16).toString('hex'))")"
printf %s "$TOKEN" | $W secret put REPORT_TOKEN >/dev/null

cat <<DONE

Done. Send these two lines back to Claude (the token only opens the anonymous usage report):

  worker address : $URL
  report password: $TOKEN

To read the numbers later:  STATS_URL=$URL STATS_TOKEN=$TOKEN node scripts/report.mjs 14
DONE
