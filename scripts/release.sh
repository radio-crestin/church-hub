#!/usr/bin/env bash
# Release helper, in two steps, because main only takes pull requests:
#
#   1. On a branch: checks the version's release notes are written and its
#      "What's new" videos made, in English and Romanian (written-notes.json
#      and make-videos.ts, the release-notes skill), bumps
#      app/tauri/tauri.conf.json, regenerates the changelog, commits and
#      pushes the branch. Open (or update) its PR and merge it.
#   2. `tag`, on the computer that made the videos: makes the release a
#      pre-release draft with the videos in it, then tags the merged commit on
#      origin/main with the version main now carries and pushes the tag.
#   3. On the release Mac, before promoting: replace CI's unsigned macOS
#      files with signed, notarized ones (`bun run release:macos:build`, then
#      `bun run release:macos:publish -- vX.Y.Z`, docs/macos-signing.md).
#   4. `promote`: once the pre-release's installers were tested by hand, marks
#      it Latest, which is what the in-app updater offers (docs/auto-update.md),
#      waits until the hub offers it, then points the Homebrew cask at it (`brew install --cask
#      radio-crestin/tap/church-hub`): version and the signed DMGs' sha256,
#      committed to radio-crestin/homebrew-tap with your gh login, which needs
#      push access there (`bun run release:homebrew`, docs/macos-signing.md).
#      It refuses while GitHub's full tests have not passed on exactly the
#      version's files (app/scripts/release/requireTested.ts), while the
#      release's macOS DMGs are still CI's unsigned ones, or while its videos
#      are missing.
#
# Before the bump it runs scripts/security-check.sh (gitleaks since the last
# tag, CodeQL locally on Linux only); any finding stops the release.
#
# CI takes over from the tag push (build-release.yml): it builds the installers
# for every platform and, with CodeQL green, publishes the release as a
# pre-release, then runs `sync-version-back` (a no-op: main already has the
# bump). It doesn't wait for the full tests (the e2e suite and the
# compiled-sidecar smoke on macOS, Windows and Linux): once the pre-release is
# out it starts them on the tag, as a run of their own (test.yml).
#
# Only a version that passed them is offered as an update: `promote` refuses any
# other, and one marked Latest on GitHub's page is put back to pre-release
# (guard-latest.yml). Red: fix main, then tag the next version. To know before
# the merge, run them on the release branch, main merged in:
#   gh workflow run test.yml --ref <release branch>
# Green on exactly the files the tag has, they aren't run again for the tag.
#
# Usage:
#   ./scripts/release.sh patch       # 0.1.71 -> 0.1.72, on the current branch
#   ./scripts/release.sh minor       # 0.1.71 -> 0.2.0
#   ./scripts/release.sh major       # 0.1.71 -> 1.0.0
#   ./scripts/release.sh 0.1.72      # explicit version
#   ./scripts/release.sh tag         # after the merge: tag origin/main, as a pre-release
#   ./scripts/release.sh promote     # after testing it: make it Latest for churches, update the brew cask
#
# Why this exists: previously the version drift between
# `tauri.conf.json` and the tags meant local builds shipped with an
# outdated `__appVersion`. Bumping here before the tag keeps the file and
# the bundled release notes in lock-step with whatever's actually tagged.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CONF_FILE="$REPO_ROOT/app/tauri/tauri.conf.json"

if [[ ! -f "$CONF_FILE" ]]; then
  echo "error: $CONF_FILE not found" >&2
  exit 1
fi

if [[ $# -ne 1 ]]; then
  echo "usage: $0 <patch|minor|major|x.y.z|tag|promote>" >&2
  exit 1
fi

ARG="$1"

REPO=radio-crestin/church-hub

# The notes and videos people see in the app after they update (the
# release-notes skill): `check` before the bump, `upload` onto the draft,
# `released` before promoting. RELEASE_NOTES=commits, on every step, releases
# with the commit list only.
whats_new() {
  [[ "${RELEASE_NOTES:-}" == "commits" ]] || bun "$REPO_ROOT/app/scripts/release/whatsNew.ts" "$@"
}

# The version origin/main carries: the one `tag` releases and `promote` ships.
main_version() {
  git -C "$REPO_ROOT" fetch -q origin main --tags
  git -C "$REPO_ROOT" show origin/main:app/tauri/tauri.conf.json \
    | grep -oE '"version"[[:space:]]*:[[:space:]]*"[^"]*"' \
    | head -1 \
    | sed -E 's/.*"([^"]*)"$/\1/'
}

# GitHub's full tests passed on exactly the version's files, or nothing goes on.
require_tested() {
  bun "$REPO_ROOT/app/scripts/release/requireTested.ts" "v$1"
}

confirm() {
  read -r -p "$1 [y/N] " CONFIRM
  case "$CONFIRM" in
    y|Y|yes|YES) ;;
    *) echo "aborted"; exit 1 ;;
  esac
}

# Step 2: tag the merged bump on origin/main, never a local commit. The draft
# is made first, as a pre-release: CI fills it and publishes it keeping that
# flag, so the updater never offers a release nobody has tried yet.
if [[ "$ARG" == "tag" ]]; then
  VERSION=$(main_version)
  if git -C "$REPO_ROOT" rev-parse -q --verify "refs/tags/v$VERSION" >/dev/null; then
    echo "error: v$VERSION is already tagged: merge a bump first" >&2
    exit 1
  fi
  whats_new check "$VERSION"
  COMMIT=$(git -C "$REPO_ROOT" rev-parse origin/main)
  confirm "Tag v$VERSION on origin/main $(git -C "$REPO_ROOT" log -1 --format='%h %s' "$COMMIT") as a pre-release?"
  if ! gh release view "v$VERSION" --repo "$REPO" >/dev/null 2>&1; then
    gh release create "v$VERSION" --repo "$REPO" --draft --prerelease \
      --target "$COMMIT" --title "Church Hub v$VERSION" \
      --notes "Being built by CI from the v$VERSION tag."
  fi
  if [[ "$(gh release view "v$VERSION" --repo "$REPO" --json isPrerelease -q .isPrerelease)" != "true" ]]; then
    echo "error: release v$VERSION exists and is not a pre-release" >&2
    exit 1
  fi
  # Before the tag: CI keeps what the draft already has.
  whats_new upload "$VERSION"
  git -C "$REPO_ROOT" tag "v$VERSION" "$COMMIT"
  git -C "$REPO_ROOT" push origin "v$VERSION"
  echo
  echo "Tagged v$VERSION."
  echo "CI builds every platform and, with CodeQL green, publishes v$VERSION as a pre-release."
  echo "Then it starts the full tests (e2e + smoke on macOS/Windows/Linux): promote needs them green."
  echo "Watch: https://github.com/$REPO/actions"
  echo "Test its installers: https://github.com/$REPO/releases/tag/v$VERSION"
  echo "On the release Mac, sign the macOS build (docs/macos-signing.md):"
  echo "  cd app && bun run release:macos:build && bun run release:macos:publish -- v$VERSION"
  echo "Then ship it to churches, and to Homebrew (radio-crestin/tap/church-hub): ./scripts/release.sh promote"
  exit 0
fi

# The version an updater manifest (latest.json) offers.
served_version() {
  curl -fsSL "$1" \
    | grep -oE '"version"[[:space:]]*:[[:space:]]*"[^"]*"' \
    | sed -E 's/.*"([^"]*)"$/\1/'
}

# The hub, where the app, the website and Homebrew download from, looks for a
# new Latest every few minutes (docs/auto-update.md).
wait_for_hub() {
  local url="https://hub.radiocrestin.ro/cdn/releases/latest.json" served
  local deadline=$((SECONDS + 1200))
  echo "Waiting for the hub to offer v$1 (up to 20 minutes)..."
  while served=$(served_version "$url") || true; [[ "$served" != "$1" ]]; do
    if ((SECONDS >= deadline)); then
      echo "error: $url offers ${served:-nothing} instead of $1: see the hub's log ([releases]), then run promote again" >&2
      exit 1
    fi
    sleep 15
  done
  echo "The hub offers v$1 to every church."
}

# Step 3: ship the tested pre-release. Latest is what the in-app updater
# offers: from the hub, and from GitHub's releases/latest for v0.1.118 and
# older. The Homebrew cask follows it.
if [[ "$ARG" == "promote" ]]; then
  VERSION=$(main_version)
  HOMEBREW_CASK="$REPO_ROOT/app/scripts/release/updateHomebrewCask.ts"
  STATE=$(gh release view "v$VERSION" --repo "$REPO" \
    --json isDraft,isPrerelease,assets \
    -q '"\(.isDraft) \(.isPrerelease) \([.assets[].name] | index("latest.json") != null)"')
  case "$STATE" in
    "false true true") ;;
    "false false true")
      echo "v$VERSION is already Latest."
      require_tested "$VERSION"
      wait_for_hub "$VERSION"
      bun "$HOMEBREW_CASK" "v$VERSION"
      exit 0
      ;;
    *)
      echo "error: v$VERSION is not a published pre-release with latest.json yet (draft, pre-release, latest.json: $STATE)" >&2
      exit 1
      ;;
  esac
  require_tested "$VERSION"
  whats_new released "$VERSION"
  # The cask takes only the signed, notarized DMGs: refuse before shipping
  # CI's unsigned macOS files to churches.
  bun "$HOMEBREW_CASK" "v$VERSION" --check
  confirm "Make v$VERSION Latest, so the in-app updater offers it to every church?"
  bun "$REPO_ROOT/app/scripts/release/publishLinuxUpdater.ts" "v$VERSION"
  gh release edit "v$VERSION" --repo "$REPO" --prerelease=false --latest
  # What v0.1.118 and older ask.
  SERVED=$(served_version "https://github.com/$REPO/releases/latest/download/latest.json")
  echo
  echo "v$VERSION is Latest; GitHub's latest.json reports $SERVED."
  [[ "$SERVED" == "$VERSION" ]] || { echo "error: latest.json should report $VERSION" >&2; exit 1; }
  # Run promote again if one of these fails: it does only them then.
  wait_for_hub "$VERSION"
  bun "$HOMEBREW_CASK" "v$VERSION"
  exit 0
fi

# Read current version with a portable regex (works on macOS bsd-sed +
# GNU sed without depending on `jq`).
CURRENT=$(grep -oE '"version"[[:space:]]*:[[:space:]]*"[^"]*"' "$CONF_FILE" \
  | head -1 \
  | sed -E 's/.*"version"[[:space:]]*:[[:space:]]*"([^"]*)".*/\1/')

if [[ -z "$CURRENT" ]]; then
  echo "error: could not read current version from $CONF_FILE" >&2
  exit 1
fi

echo "Current version: $CURRENT"

# Compute the new version.
case "$ARG" in
  patch|minor|major)
    IFS='.' read -r MAJ MIN PAT <<<"$CURRENT"
    case "$ARG" in
      patch) PAT=$((PAT + 1)) ;;
      minor) MIN=$((MIN + 1)); PAT=0 ;;
      major) MAJ=$((MAJ + 1)); MIN=0; PAT=0 ;;
    esac
    NEW="$MAJ.$MIN.$PAT"
    ;;
  *)
    # Explicit version. Reject anything that isn't bare semver — the
    # sync-version-back job strips pre-release suffixes anyway, but we
    # want the local commit to be unambiguous.
    if [[ ! "$ARG" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      echo "error: '$ARG' is not a valid x.y.z version" >&2
      exit 1
    fi
    NEW="$ARG"
    ;;
esac

if [[ "$NEW" == "$CURRENT" ]]; then
  echo "Nothing to do — version is already $NEW."
  exit 0
fi

echo "New version:     $NEW"

# The release notes people read in the app and the videos of its "What's new"
# window: written and made by whoever cuts the release, from the commits since
# the last tag, which this lists when the notes are missing.
whats_new check "$NEW"

# The bump goes in through a pull request: main's rule set refuses pushes.
BRANCH=$(git -C "$REPO_ROOT" rev-parse --abbrev-ref HEAD)
if [[ "$BRANCH" == "main" ]]; then
  echo "error: main only takes pull requests: bump on a branch (git switch -c release/v$NEW)" >&2
  exit 1
fi

if [[ -n "$(git -C "$REPO_ROOT" status --porcelain)" ]]; then
  echo "error: working tree not clean — commit or stash first" >&2
  exit 1
fi

# No release without the security checks, run here because main's rule set
# no longer requires them on pull requests: gitleaks over every commit since
# the last tag, and CodeQL with the same suite as CI. Any finding stops it.
"$SCRIPT_DIR/security-check.sh"

confirm "Bump to v$NEW on $BRANCH?"

# Patch the file in place.
if [[ "$(uname)" == "Darwin" ]]; then
  sed -i '' -E "s/(\"version\"[[:space:]]*:[[:space:]]*)\"[^\"]*\"/\1\"$NEW\"/" "$CONF_FILE"
else
  sed -i -E "s/(\"version\"[[:space:]]*:[[:space:]]*)\"[^\"]*\"/\1\"$NEW\"/" "$CONF_FILE"
fi

# Regenerate the changelog (CHANGELOG.md + bundled changelog.json) from git
# history. Runs *after* the version bump but *before* the tag, so the top
# entry captures the new version and the shipping build bundles its own notes.
echo "Regenerating changelog..."
bun "$REPO_ROOT/app/scripts/generate-changelog.ts"

# Commit and push the branch; the tag comes after the merge (step 2).
git -C "$REPO_ROOT" add \
  app/tauri/tauri.conf.json \
  CHANGELOG.md \
  app/apps/client/src/features/release-notes/changelog.generated.json
git -C "$REPO_ROOT" commit -m "chore: bump version to $NEW"
git -C "$REPO_ROOT" push -u origin "$BRANCH"

echo
echo "Bumped to v$NEW on $BRANCH."
echo "Merge its pull request, then tag it: ./scripts/release.sh tag"
