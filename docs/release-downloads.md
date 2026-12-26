# Release downloads
How the app's installers, updates, release notes, "What's new" videos and song files get from GitHub's releases to people, through Church Hub's own bucket and `hub.radiocrestin.ro`.
Open it before a release, when a download or an update is missing, or before you change `churchhub-backend/src/releases/` or `src/node/releases/`.

## Who asks what
Releases are still built and published on GitHub. The hub copies them into its bucket by itself, and everyone downloads from the hub, through Cloudflare.

| Address under `https://hub.radiocrestin.ro/cdn/releases/` | What it is | Who asks it |
|---|---|---|
| `latest.json` | the version offered to everyone, for the in-app updater | the installed app (GitHub's `latest.json` is its second address, used only when the hub can't be reached), Homebrew, `release.sh promote` |
| `index.json` | the versions, newest first, with their files | the website, the app's check for updates |
| `notes.json` | the versions' release notes | the app's updates page, *About* and *What's new* |
| `latest/<name>`, `v0.1.119/<name>` | a fixed address, redirected to the file | the README, Homebrew, the "What's new" videos |
| `song-sources/<name>` | the song files, redirected the same way | the app's song sources |
| `files/<sha256>/<name>` | the files themselves | whoever followed one of the above |

- **Caching**: the lists and the fixed addresses are kept 5 seconds by Cloudflare, the files a year. A file's address holds its SHA-256, so a changed file has a new address and an old copy is never served in its place.
- **v0.1.118 and older** only know GitHub's address and go on updating from there.
- **What stays on GitHub**: the source code, the issues, the star count, and the release page itself.

## How the hub copies
A process of its own next to the backend's (`src/node/releases/startReleasesWorker.ts`) does one thing at a time, on its own clock. Whatever goes wrong in it, running out of memory too, the hub goes on; it starts again 15 minutes later. No request from outside can start it or choose what it copies.

| What | How often | From |
|---|---|---|
| The versions: a new one, one promoted, files replaced by the signing | every 5 minutes | `api.github.com`, `github.com`, `release-assets.githubusercontent.com` |
| The `song-sources` release | every hour | the same |
| Cântări Creștine, built from the site ([managed-song-sources.md](managed-song-sources.md)) | once a day | `www.cantaricrestine.ro` |
| The cleanup | every 5 minutes | the bucket |

Those four hosts, written exactly so, are all it needs on the internet. A redirect to any other is refused before it is asked, and the log names it.

- **Whole or not at all**: a file is streamed into the bucket in 8 MB parts and is kept only if its size and its SHA-256 are GitHub's. A version is recorded once all its files are there, and `latest.json` changes only then. Until that moment people get the version before it. A version withdrawn on GitHub (made a pre-release again, or deleted) is offered no more at the next look; if the one before it isn't whole here either, `latest.json` is not found and the updater asks GitHub.
- **The record**: `releases/state.json` in the bucket says what every address answers. It is written after the files it names, so a list never points to a file that isn't there.
- **Trouble**: a file that fails is tried again after 5 minutes, then after ever longer, up to 6 hours. One version's trouble doesn't hold the others. Past GitHub's request limit it waits until GitHub says. Each failure is one log line starting with `[releases]`.

## What is kept
- **All the files**: Latest, the two stable versions before it, and the newest pre-release.
- **The "What's new" videos**: the newest 10 versions.
- **The notes**: the newest 30 versions.
- **The song files**: the ones in use.

That is about 5 GB. A file nothing names any more is removed after a week. The cleanup lists and removes only under `releases/files/`: the code that reaches the bucket (`releaseStore.ts`) refuses any other key, so `churches/` and `libraries/` can't be touched.

## Settings
Only the backend whose `PUBLIC_BASE_URL` is on `hub.radiocrestin.ro` copies anything; a church's own backend doesn't. It uses the sync bucket's `S3_*` settings. The rest have a default and exist for tests:

| Name | |
|---|---|
| `RELEASES_SOURCE_URL` | Stands in for GitHub, its API and its downloads both; also turns the copying on elsewhere |
| `RELEASES_CHECK_SECONDS`, `SONG_SOURCES_CHECK_SECONDS` | How often it looks (300, 3600) |
| `CANTARI_CRESTINE_API_URL`, `CANTARI_CRESTINE_CHECK_SECONDS` | The song site's API, and how often it is read (86400) |
| `CANTARI_CRESTINE_MIN_SONGS` | Fewer songs than this and the site's answer is not believed (28000) |

## The first release with it: v0.1.119
The order matters: an app built from v0.1.119 asks the hub, so the hub comes first.
1. Let the hub's network reach the four hosts above.
2. Deploy the backend, then wait for its copies: `curl -s https://hub.radiocrestin.ro/cdn/releases/latest.json | jq .version` answers GitHub's Latest, and `curl -sL https://hub.radiocrestin.ro/cdn/releases/song-sources/cantari-crestine.json | jq .songCount` answers about 31,000.
3. Deploy the website, whose buttons lead to those copies.
4. Tag v0.1.119, sign its macOS files and promote it as always ([auto-update.md](auto-update.md#pre-release-first-then-latest)).

## Checking and mending
- **What people get now**: `curl -s https://hub.radiocrestin.ro/cdn/releases/latest.json | jq .version`.
- **A version isn't there**: the backend's log, lines with `[releases]`, says why. It appears within about 5 minutes of being published or promoted, plus the time to copy it.
- **Going back to an older version**: mark it Latest on GitHub; the hub follows within minutes.
- **The hub is down**: installed apps find their update on GitHub. The website, the notes and the song files wait for the hub.
