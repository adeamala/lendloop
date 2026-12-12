#!/usr/bin/env bash
# Starts n8n + Mailpit, creates the SMTP credential, imports and publishes the workflows.
# Safe to re-run: imports overwrite by id. Secrets are read from automation/.env and never written to the repo.
set -euo pipefail
cd "$(dirname "$0")"

[ -f .env ] || { echo "Missing automation/.env (copy .env.example and fill it in)"; exit 1; }
set -a; . ./.env; set +a
: "${AUTOMATION_HMAC_SECRET:?AUTOMATION_HMAC_SECRET is required in automation/.env}"
: "${N8N_ENCRYPTION_KEY:?N8N_ENCRYPTION_KEY is required in automation/.env}"

wait_n8n() {
  for _ in $(seq 1 60); do curl -fs http://127.0.0.1:5690/healthz/readiness >/dev/null && return; sleep 2; done
  echo "n8n did not become healthy"; exit 1
}

mkdir -p n8n-data   # created by us (not by Docker as root) so the container can write to it
# First start initialises the database and encryption key. Then import while n8n is stopped:
# the CLI and a running instance must not write the same SQLite file at once.
docker compose up -d
wait_n8n
docker compose stop n8n
n8n_cli() { docker compose run --rm -T --no-deps --entrypoint sh n8n -c "$1"; }

# The SMTP credential points at Mailpit. It is streamed into the container and deleted with it.
n8n_cli 'cat > /tmp/creds.json && n8n import:credentials --input=/tmp/creds.json' <<'JSON'
[{"id": "lendloopSmtp0001", "name": "LendLoop SMTP", "type": "smtp",
  "data": {"host": "mailpit", "port": 1025, "secure": false, "disableStartTls": true, "user": "", "password": ""}}]
JSON
n8n_cli "n8n import:workflow --separate --input=/import/workflows && for id in $(tr '\n' ' ' < workflows/ids.txt); do n8n publish:workflow --id=\$id; done"
docker compose up -d n8n
wait_n8n

cat <<TXT

Ready.
  n8n editor ... http://localhost:5690/   (create the owner account on first visit)
  Test inbox ... http://localhost:8029/
  Loan events .. POST http://localhost:5690/webhook/lendloop/loan-event
Set this on the Convex deployment so it can reach n8n:
  npx convex env set N8N_LOAN_EVENT_WEBHOOK_URL http://127.0.0.1:5690/webhook/lendloop/loan-event
TXT
