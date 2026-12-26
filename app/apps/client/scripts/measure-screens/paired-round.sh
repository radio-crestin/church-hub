#!/usr/bin/env bash
# The same screens with two builds of the client, side by side at the same
# moment, so both meet the same load; a few times over. SHARDS (3): how many
# parts at once; 2 with --service, whose music player takes a port too.
#   scripts/measure-screens/paired-round.sh <work dir> <first port> <name> <times> <client a> <client b> [round.ts flags]
set -uo pipefail
work=$1 port=$2 name=$3 times=$4 a=$5 b=$6
shift 6
shards=${SHARDS:-3}
mkdir -p "$work/$name"
exec 9>/tmp/church-hub-measuring.lock
flock 9
for n in $(seq "$times"); do
  echo "round $n: load $(cut -d' ' -f1-3 /proc/loadavg)"
  at=$port
  for shard in $(seq "$shards"); do
    for side in a b; do
      CLIENT_DIST_PATH="${!side}" bun scripts/measure-screens/round.ts "$work" $at \
        "$work/$name/$side-$n-$shard.jsonl" --shard "$shard/$shards" "$@" 9>&- >/dev/null &
      at=$((at + 1))
    done
  done
  wait
done
echo "end: load $(cut -d' ' -f1-3 /proc/loadavg)"
