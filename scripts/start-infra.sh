#!/usr/bin/env bash
# Company OS — infrastructure + service supervisor (idempotent)
# Starts: userspace PostgreSQL 17.2 (port 5433) + NestJS API (port 4000)
set -u
ROOT="/home/z/my-project"
PG_BIN="$ROOT/scratch/pgjar/bin"
PG_DATA="$ROOT/db/pgdata"
PG_PORT=5433
API_DIR="$ROOT/services/companyos-api"
LOG_DIR="$ROOT/.zscripts"
mkdir -p "$LOG_DIR" "$ROOT/db"

# Load env overrides from project .env (DATABASE_URL, JWT_SECRET, API_PORT)
if [ -f "$ROOT/.env" ]; then
  set -a; . "$ROOT/.env"; set +a
fi
export DATABASE_URL="${DATABASE_URL:-postgresql://postgres@127.0.0.1:${PG_PORT}/companyos?schema=public}"
export JWT_SECRET="${JWT_SECRET:-coos-dev-secret-3f8a1c-change-in-production}"
export API_PORT="${API_PORT:-4000}"

# 1) PostgreSQL
if "$PG_BIN/pg_ctl" -D "$PG_DATA" status > /dev/null 2>&1; then
  echo "[infra] postgres already running"
else
  echo "[infra] starting postgres…"
  "$PG_BIN/pg_ctl" -D "$PG_DATA" -o "-p ${PG_PORT} -c listen_addresses=127.0.0.1 -k ${PG_DATA}" -l "$ROOT/db/pg.log" start >> "$LOG_DIR/infra.log" 2>&1
  sleep 1
fi

# Ensure the database exists (first boot)
if ! "$PG_BIN/pg_ctl" -D "$PG_DATA" status > /dev/null 2>&1; then
  echo "[infra] ERROR: postgres failed to start"; exit 1
fi
"$PG_BIN/postgres" --version > /dev/null 2>&1 || true

# 2) API service
API_PID=$(lsof -t -i :$API_PORT -sTCP:LISTEN 2>/dev/null | head -1 || true)
if [ -n "${API_PID}" ] && kill -0 "$API_PID" 2>/dev/null; then
  echo "[infra] api already running (pid $API_PID)"
else
  echo "[infra] starting companyos-api on :$API_PORT…"
  cd "$API_DIR"
  nohup bun "$API_DIR/src/main.ts" >> "$LOG_DIR/api.log" 2>&1 &
  echo $! > "$LOG_DIR/api.pid"
  cd "$ROOT"
fi

# 3) Wait for API health
for i in $(seq 1 30); do
  if curl -sf --max-time 2 "http://127.0.0.1:$API_PORT/api/v1/health" > /dev/null 2>&1; then
    echo "[infra] api healthy"; exit 0
  fi
  sleep 1
done
echo "[infra] WARNING: api not healthy after 30s — check $LOG_DIR/api.log"
exit 2
