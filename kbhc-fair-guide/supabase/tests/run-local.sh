#!/usr/bin/env bash
# Runs the migration and RLS tests against a throwaway local Postgres (16+).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
export PATH="${bin:+$bin:}$PATH"
dir="$(mktemp -d)"
port=54329
cleanup() { pg_ctl -D "$dir" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"; }
trap cleanup EXIT
run() { if [ "$(id -u)" = 0 ]; then chown -R postgres "$dir"; su postgres -s /bin/bash -c "PATH='$PATH' $*"; else bash -c "$*"; fi; }
run initdb -D "$dir" -U postgres -A trust >/dev/null
run pg_ctl -D "$dir" -o "'-p $port -k $dir -c listen_addresses='''" -l "$dir/log" -w start >/dev/null
psql_() { psql -h "$dir" -p $port -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
psql_ -c 'create database t'
psql_ -d t -f "$here/stubs.sql"
psql_ -d t -f "$here/../migrations/20261201000000_init.sql"
psql_ -d t -f "$here/rls.test.sql"
