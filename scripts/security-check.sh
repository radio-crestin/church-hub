#!/usr/bin/env bash
# Local security checks before a release (release.sh runs this before the
# version bump; run it by hand any time):
#
#   1. gitleaks over every commit since the last release tag (.gitleaks.toml).
#   2. CodeQL, the same languages and query suite as .github/workflows/codeql.yml
#      (javascript-typescript, actions, rust; build-mode none; the default
#      code-scanning suite, the CLI's default as in CI; the same paths-ignore).
#
# CodeQL runs by default only on Linux (the release machine): on macOS and
# Windows it needs ~2 GB for the bundle plus a Rust build, so there `all`
# runs gitleaks only; `codeql` runs it there on purpose. CI's CodeQL still
# gates every tag (build-release.yml).
#
# Fails on any gitleaks finding and on any error- or warning-level CodeQL
# alert (or one rated high/critical security severity). Works on macOS, Linux
# and Windows (Git Bash). Needs gitleaks, bun and the CodeQL bundle (the CLI
# with its query packs, offline) on PATH, or CODEQL=<path to its codeql>, or
# in ~/.local/share/codeql-bundle/codeql, where Linux's machine setup puts it.
#
# Usage: ./scripts/security-check.sh [gitleaks|codeql]   (default: both on Linux, gitleaks elsewhere)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ONLY="${1:-all}"
LANGUAGES=(javascript-typescript actions rust)

os_name() {
  case "$(uname -s 2>/dev/null)" in
    Darwin) echo macos ;;
    Linux) echo linux ;;
    MINGW* | MSYS* | CYGWIN*) echo windows ;;
    *) echo other ;;
  esac
}

# codeql.exe on Windows takes Windows paths, not Git Bash's /c/... ones.
native_path() {
  if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else echo "$1"; fi
}

install_hint() {
  echo "error: $1 is not installed: the release's security check needs it." >&2
  case "$1:$(os_name)" in
    gitleaks:macos) echo "Install it:  brew install gitleaks" >&2 ;;
    gitleaks:linux) echo "Install it:  sudo apt install gitleaks   (or a release binary: https://github.com/gitleaks/gitleaks/releases)" >&2 ;;
    gitleaks:windows) echo "Install it:  winget install Gitleaks.Gitleaks   (or: scoop install gitleaks)" >&2 ;;
    codeql:*)
      local bundle
      case "$(os_name)" in macos) bundle=osx64 ;; windows) bundle=win64 ;; *) bundle=linux64 ;; esac
      {
        echo "Install the CodeQL bundle (the CLI and its query packs), then put its folder on PATH:"
        echo "  curl -fsSLO https://github.com/github/codeql-action/releases/latest/download/codeql-bundle-$bundle.tar.gz"
        echo "  tar -xzf codeql-bundle-$bundle.tar.gz   # makes ./codeql/codeql"
        echo "(or set CODEQL=/path/to/codeql/codeql)"
        [[ "$(os_name)" != linux ]] || echo "On Linux, scripts/setup/linux.sh installs it into ~/.local/share/codeql-bundle and ~/.local/bin."
      } >&2
      ;;
    *) echo "Install it and put it on PATH." >&2 ;;
  esac
  exit 1
}

run_gitleaks() {
  command -v gitleaks >/dev/null 2>&1 || install_hint gitleaks
  local last_tag range
  last_tag=$(git -C "$REPO_ROOT" describe --tags --abbrev=0 --match 'v[0-9]*' 2>/dev/null || true)
  range="${last_tag:+$last_tag..}HEAD"
  echo "== gitleaks: commits $range"
  if ! gitleaks git --redact --verbose --no-banner --config "$REPO_ROOT/.gitleaks.toml" \
    --log-opts="$range" "$REPO_ROOT"; then
    echo "error: gitleaks found a secret in $range: remove it from history before releasing." >&2
    return 1
  fi
}

# CODEQL, else codeql on PATH, else the bundle Linux's machine setup (scripts/setup/linux.sh) installs,
# else one installed by hand into the per-user cache.
find_codeql() {
  local dir
  [[ -z "${CODEQL:-}" ]] || { echo "$CODEQL"; return; }
  command -v codeql >/dev/null 2>&1 && { echo codeql; return; }
  for dir in "${XDG_DATA_HOME:-$HOME/.local/share}" "${XDG_CACHE_HOME:-$HOME/.cache}"; do
    [[ -x "$dir/codeql-bundle/codeql/codeql" ]] && { echo "$dir/codeql-bundle/codeql/codeql"; return; }
  done
  echo codeql
}

run_codeql() {
  local codeql
  codeql=$(find_codeql)
  command -v "$codeql" >/dev/null 2>&1 || install_hint codeql
  command -v bun >/dev/null 2>&1 || install_hint bun

  local work
  work=$(mktemp -d)
  # shellcheck disable=SC2064 # expand now: $work is local
  trap "rm -rf '$work'" RETURN
  cat >"$work/config.yml" <<'EOF'
paths-ignore:
  - '**/node_modules/**'
  - '**/dist/**'
  - '**/target/**'
  - 'app/apps/server/src/db/migrations/embedded.ts'
EOF

  # The Rust extractor runs `cargo check` on the Tauri shell: a fresh target
  # dir costs over an hour; this one (gitignored, `cargo clean` empties it)
  # makes the next run take minutes.
  export CODEQL_EXTRACTOR_RUST_OPTION_CARGO_TARGET_DIR="${CODEQL_EXTRACTOR_RUST_OPTION_CARGO_TARGET_DIR:-$(native_path "$REPO_ROOT/app/tauri/target/codeql")}"

  local lang sarifs=()
  for lang in "${LANGUAGES[@]}"; do
    echo "== CodeQL: $lang"
    SECONDS=0
    "$codeql" database create "$(native_path "$work/db-$lang")" \
      --language="$lang" --build-mode=none --overwrite --threads=0 \
      --source-root="$(native_path "$REPO_ROOT")" \
      --codescanning-config="$(native_path "$work/config.yml")" >"$work/create-$lang.log" 2>&1 \
      || { cat "$work/create-$lang.log" >&2; echo "error: CodeQL could not build the $lang database" >&2; return 1; }
    echo "   database: ${SECONDS}s"
    SECONDS=0
    "$codeql" database analyze "$(native_path "$work/db-$lang")" \
      --threads=0 --format=sarif-latest \
      --output="$(native_path "$work/$lang.sarif")" >"$work/analyze-$lang.log" 2>&1 \
      || { cat "$work/analyze-$lang.log" >&2; echo "error: CodeQL could not analyse $lang" >&2; return 1; }
    echo "   analysis: ${SECONDS}s"
    sarifs+=("$work/$lang.sarif")
  done
  bun "$SCRIPT_DIR/codeql-serious-alerts.ts" "${sarifs[@]}"
}

# Each check exits on failure itself: `set -e` doesn't stop at a function
# that fails inside an `&&` list, so they are never chained.
case "$ONLY" in
  gitleaks | codeql | all) ;;
  *) echo "usage: $0 [gitleaks|codeql]" >&2; exit 1 ;;
esac
if [[ "$ONLY" != codeql ]]; then run_gitleaks || exit 1; fi
if [[ "$ONLY" == all && "$(os_name)" != linux ]]; then
  echo "== CodeQL: skipped on $(os_name) (Linux only by default; CI runs it on the tag). Run it here: $0 codeql"
elif [[ "$ONLY" != gitleaks ]]; then
  run_codeql || exit 1
fi
echo "Security check passed."
