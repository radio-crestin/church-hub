#!/usr/bin/env bash
# PostToolUse hook — warns when an i18n locale file was edited without
# the matching en/ or ro/ counterpart having the same keys.
# CLAUDE.md mandates en + ro parity for every namespace.
#
# Exit codes:
#   0 — nothing to flag; 2 — out of sync: stderr goes to Claude (PostToolUse: the edit already happened, nothing is blocked).

set -u

payload="$(cat)"
file_path="$(printf '%s' "$payload" | bun -e 'const d=JSON.parse(await Bun.stdin.text());console.log(d.tool_input?.file_path??"")' 2>/dev/null)"

[ -z "$file_path" ] && exit 0
[ -z "${CLAUDE_PROJECT_DIR:-}" ] && exit 0

# Claude Code on Windows hands over C:\ paths: compare them with forward slashes
file_path="${file_path//\\//}"
project_dir="${CLAUDE_PROJECT_DIR//\\//}"

# Only operate on edits inside this repo's i18n/locales/<lang>/<ns>.json
case "$file_path" in
  "$project_dir"/app/apps/client/src/i18n/locales/*/*.json) ;;
  *) exit 0 ;;
esac

# Extract locale + namespace from the path
ns_file="${file_path##*/}"            # e.g. songs.json
locale_dir="${file_path%/*}"          # .../locales/en
locale="${locale_dir##*/}"            # en
locales_root="${locale_dir%/*}"       # .../locales

# Find the two primary locales' counterparts
en_file="$locales_root/en/$ns_file"
ro_file="$locales_root/ro/$ns_file"

[ ! -f "$en_file" ] && exit 0
[ ! -f "$ro_file" ] && exit 0

# Compare the flattened key sets with bun (python3 is missing in Git Bash on Windows)
diff_out="$(EN_FILE="$en_file" RO_FILE="$ro_file" bun -e '
const keys = (o, p = "") =>
  o && typeof o === "object" && !Array.isArray(o) ? Object.entries(o).flatMap(([k, v]) => [p + k, ...keys(v, `${p}${k}.`)]) : []
const read = async (f) => new Set(keys(await Bun.file(f).json()))
const en = await read(process.env.EN_FILE)
const ro = await read(process.env.RO_FILE)
const line = (label, list) => {
  if (list.length) console.log(`${label}: ${list.slice(0, 8).join(", ")}${list.length > 8 ? ` (+${list.length - 8} more)` : ""}`)
}
line("missing in ro", [...en].filter((k) => !ro.has(k)).sort())
line("missing in en", [...ro].filter((k) => !en.has(k)).sort())
' 2>/dev/null)"

if [ -n "$diff_out" ]; then
  echo "[i18n-parity] $ns_file out of sync between en/ and ro/:" >&2
  printf '  %s\n' "$diff_out" >&2
  exit 2
fi
exit 0
