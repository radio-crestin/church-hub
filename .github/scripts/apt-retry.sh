#!/usr/bin/env bash
# apt-retry.sh <command that installs packages> [arguments]
#
# Runs it as root on a GitHub Linux machine, after an `apt-get update`: at most
# four minutes, three times. The packages' server hangs at times (66 minutes
# once, for what takes half a minute), and a step's own time limit can't stop
# apt, which runs as root. After the first try GitHub's mirror is left out, so
# the others go to Ubuntu's own servers.
set -euo pipefail
LIMIT=${APT_TRY_SECONDS:-240}
MIRRORS=/etc/apt/apt-mirrors.txt

sudo tee /etc/apt/apt.conf.d/99-apt-retry >/dev/null <<'CONF'
Acquire::Retries "2";
Acquire::http::Timeout "20";
Acquire::https::Timeout "20";
DPkg::Lock::Timeout "30";
CONF

for try in 1 2 3; do
  if sudo env "PATH=$PATH" DEBIAN_FRONTEND=noninteractive \
    timeout --kill-after=10 "$LIMIT" sh -c 'apt-get update && "$@"' sh "$@"; then
    exit 0
  fi
  echo "::warning::Try $try of 3 to install packages failed or took over $LIMIT seconds: $*"
  if [ -f "$MIRRORS" ]; then sudo sed -i '/azure\.archive/d' "$MIRRORS"; fi
  # What a stopped try left half installed.
  sudo dpkg --configure -a || true
done
echo "::error::The packages could not be installed: $*"
exit 1
