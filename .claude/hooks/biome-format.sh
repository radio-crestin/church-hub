#!/usr/bin/env bash
# PostToolUse hook — runs Biome --write on the edited file.
# Reads Claude Code hook payload from stdin: { tool_input: { file_path: "..." }, ... }
# Always exits 0 so a Biome failure never blocks an edit.

set -u

payload="$(cat)"
file_path="$(printf '%s' "$payload" | bun -e 'const d=JSON.parse(await Bun.stdin.text());console.log(d.tool_input?.file_path??"")' 2>/dev/null)"

[ -z "$file_path" ] && exit 0
[ -z "${CLAUDE_PROJECT_DIR:-}" ] && exit 0

# Claude Code on Windows hands over C:\ paths: compare them with forward slashes
file_path="${file_path//\\//}"
project_dir="${CLAUDE_PROJECT_DIR//\\//}"

# Only operate on files inside the app/ workspace (Biome lives there)
case "$file_path" in
  "$project_dir"/app/*) ;;
  *) exit 0 ;;
esac

# Only JS/TS/JSON sources
case "$file_path" in
  *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs|*.json) ;;
  *) exit 0 ;;
esac

cd "$project_dir/app" 2>/dev/null || exit 0

# Run biome quietly; never propagate non-zero
bunx --bun biome check --write "$file_path" >/dev/null 2>&1 || true
exit 0
