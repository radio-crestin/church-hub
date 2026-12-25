#!/usr/bin/env bash
# Measures every screen once the machine is quiet, a few parts at a time, each
# with its own server and browser. One result file per part in <work dir>/<name>.
#   scripts/measure-screens/quiet-round.sh <work dir> <first port> <name> <parts> [round.ts flags]
set -uo pipefail
work=$1 port=$2 name=$3 parts=$4
shift 4
mkdir -p "$work/$name"
exec 9>/tmp/church-hub-measuring.lock
flock 9
for _ in $(seq 200); do
  awk '{exit !($1 < 8)}' /proc/loadavg && break
  sleep 5
done
echo "start: load $(cut -d' ' -f1-3 /proc/loadavg)"
for i in $(seq "$parts"); do
  bun scripts/measure-screens/round.ts "$work" $((port + i - 1)) "$work/$name/$i.jsonl" --shard "$i/$parts" "$@" 9>&- &
done
wait
echo "end: load $(cut -d' ' -f1-3 /proc/loadavg)"
