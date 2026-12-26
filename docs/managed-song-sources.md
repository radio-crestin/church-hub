# Managed song sources
How Church Hub computes its own song sources (Resurse Creștine and Cântări Creștine) and publishes them on `hub.radiocrestin.ro`, where the app reads them.
Open it to trigger a run, check what a run published, or add another managed source.

## What runs
- `.github/workflows/resurse-crestine-archive.yml`, daily at 03:17 UTC and on demand:
  1. builds the archive from resursecrestine.ro (`app/apps/server/scripts/build-resurse-crestine-archive.ts`);
  2. reads the release's `resurse-crestine.chsongs.sha256`;
  3. when the new bundle's checksum differs, uploads the three files to this repository's `song-sources` release (`gh release upload --clobber`). The hub copies them from there within the hour, all at once ([release-downloads.md](release-downloads.md)).
- The hub itself, once a day, for every song on cantaricrestine.ro (`churchhub-backend/src/node/releases/songSite/`):
  1. reads the whole site;
  2. builds its files and stores those that changed;
  3. stores the index, then points to it: an app never sees an index before its files. Nothing changed: nothing is stored.
- Permissions: the workflow's default token is `contents: read`; only its `rebuild` job gets `contents: write`, which uploading release assets needs. The checkout keeps no credentials (`persist-credentials: false`). No other secret or variable is used.

## What the hub holds
Under `https://hub.radiocrestin.ro/cdn/releases/song-sources/`:
```
resurse-crestine.chsongs          the song bundle (a ZIP: manifest.json plus one OpenSong file per song)
resurse-crestine-opensong.zip     the same bytes, for other programs
resurse-crestine.chsongs.sha256   the bundle's checksum: the `checksum` in its manifest.json
```
and the same three for `bcev-baicoi`, a built-in source read and checked the same way (published once; no workflow updates it). Cântări Creștine is kept in small files instead:
```
cantari-crestine.json             the index: each file's name, SHA-256, size and number of songs, and one checksum of them all
cantari-crestine-00.json.gz       about 500 songs, those whose id hashes to this file
…
cantari-crestine-63.json.gz
```
The release's `laudele-domnului` and `pe-drumul-credintei` files are old copies no version reads.

## Cântări Creștine: all of cantaricrestine.ro
- **Reading the site**: its API gives 500 songs a page, so the whole site (31,766 songs in December 2026, 42 MB) is 64 requests, 2 seconds apart, once a day, from the hub alone: the apps never call the site. One reading takes at most 200 pages, 4 MB a page, 64 MB in all and 10 minutes; past any of them it stops, so a new version of the app never waits long behind it. When a page fails, the songs read are not as many as the site says it has, or there are fewer than `CANTARI_CRESTINE_MIN_SONGS` (28,000), the hub stores nothing, says why in its log and tries again later, so the published copy stays.
- **What a song carries**: the site's own id, its number, and its book or theme by the site's symbol (`songSite/siteCollections.ts`; a book the site adds later comes with the API's name for it, without diacritics, until it is listed there). A song in "Diverse" has neither. Songs without lyrics are left out.
- **`catalogue: true`** in its config: a song the library has only under the same name is another song or another version, never taken for the same one. In Song discovery its songs are filtered by book and theme and are not ticked at first. Imported songs are tagged with their book or theme, which the library filters by.
- **Added by default**: like every source, its new songs are added by the background sync, unless the church turned off *Sync new songs and updates automatically* or this source (below). One the library has under another title, and one the church deleted, are only offered in Song discovery.
- **`replaces`**: it took the place of the `laudele-domnului` and `pe-drumul-credintei` sources. At each check, library songs linked to those are linked to it (the same site ids), so they are never offered again.
- **Terms**: free to view, copy and distribute, never to sell (cantaricrestine.ro/termeni-si-conditii.php); `terms` in the config shows them in Song discovery.
- **Before the first release that has this source**, the hub must have built it once: until then the app shows the source with a download error in Settings and tries again later.

## How the app syncs the sources
In a process of its own ([heavy-work.md](heavy-work.md)), one source at a time (`app/apps/server/src/service/song-sources/updates/`):
- **When**: half a minute after start, then daily (`scheduleSongUpdates.ts`). Never while something is on the projector or a stream or recording runs: it stops after the batch it is at and goes on 5 minutes later. Offline, or a source that can't be reached: again after an hour, then after ever longer, up to a day.
- **How light**: after each batch it rests three times as long as the batch took, so it uses at most a quarter of one processor core. A sync the user asks for (*Check now*, *Check sources*) does not rest.
- **What it downloads**: the index (about 9 KB), then only the files whose hash is not the one last checked. A file is checked against its SHA-256, compared with the library 250 songs at a time, and the new songs are written in bulk, 250 at a time. The files already checked are remembered next to the source's cache, so a sync that stopped (a restart, a lost connection) goes on from there.
- **No doubles**: a source's song gets the same `uuid` in every library that adds it (`sourceSongUuid.ts`), so two computers that each add it have one song once they sync. A song edited in the library is never changed by the sync; its new version waits in Song discovery.
- **The list of libraries**: Settings › Songs › Get songs, *Song libraries* (also in Song discovery): the built-in sources first, Resurse Creștine at the top, then those added by link, then the ones other churches list. Each shows its number of songs: as the last check counted them, until then the `songCount` in its config, which is what the backend's admins see too. Refresh it when a source has grown much.
- **Turning a source off**: its switch in that list. Kept in the setting `song_sources_off` (the ids turned off, so a new source starts on), shared by the church's computers.
- `CHURCH_HUB_SONG_UPDATES_AT_START`: `false` starts no sync on its own (the e2e server); a number is the delay in milliseconds before it starts and before it goes on (specs that watch it).

## How the app reads a `.chsongs` source
- The source's config (`app/apps/server/src/service/song-sources/built-in/resurse-crestine.json`) has the hub's copy of the file as its `url`.
- To see whether the songs changed, the server reads only the `.sha256` (`readSourceChecksum.ts`).
- To read the songs it downloads the `.chsongs` and refuses it unless every ZIP entry matches its CRC-32 and the manifest's checksum equals the `.sha256` (`downloadSongFile.ts`): a damaged download, an upload caught half-way or a stale copy fails the check (and is tried again at the next one) instead of importing.
- `CHURCH_HUB_SONG_SOURCES_RELEASE_URL` points the built-in sources at another place (a fork's, or the e2e suite's stand-in, `e2e/song-sources-release.api.spec.ts`).

## Trigger a run
The workflow runs from `main`:
```bash
gh workflow run resurse-crestine-archive.yml --repo radio-crestin/church-hub --ref main
gh run watch --repo radio-crestin/church-hub
gh release view song-sources --repo radio-crestin/church-hub   # the assets and when they changed
```
An unchanged run logs the checksum and skips the upload.

## Adding another managed source
1. Write a build script that writes `<id>.chsongs` (with `assembleBundle` and `zipBundleFiles`, as the Resurse Creștine one does) and `<id>.chsongs.sha256` holding the bundle's checksum.
2. Give it a workflow like `resurse-crestine-archive.yml`, with the same permissions, uploading to the `song-sources` release, which the hub copies whole.
3. Add its config in `app/apps/server/src/service/song-sources/built-in/`, with `https://hub.radiocrestin.ro/cdn/releases/song-sources/<id>.chsongs` as its `url` and its number of songs as `songCount`, and list it in `built-in/index.ts`. A category for its songs goes in `src/db/fixtures/default-song-categories.json`: each installation gets a new one once, at its next start.

## As a shared library, featured and shipped offline (CH-177)
The sources Church Hub manages are also published in the shared library format (`app/packages/song-formats/src/library`: a manifest and gzipped shards of about 500 songs) under `libraries/<sourceId>/` in the sync bucket, so every app reads them the way it reads a church's shared songs.
- **Publishing**: `bun scripts/publish-library.ts <file.chsongs> <sourceId> [name] [category]` (in `app/apps/server`, with `LIBRARY_PUBLISH_TOKEN` and `CHURCH_HUB_SYNC_URL`). It sends only the shards the bucket lacks, and nothing when the songs are unchanged. With `--out <dir>` it sends nothing and needs no token: it writes the manifest and shards into `<dir>` at the bucket's keys, for an admin to upload by hand (the phone app's public library, docs/mobile-apps.md). The sync service accepts writes to libraries that belong to no church from a signed-in curator or from that token (`LIBRARY_PUBLISH_TOKEN` on the service).
- **The workflow step** (to add to `resurse-crestine-archive.yml` by a person: the agents' GitHub App cannot change workflows), after "Publish to the song-sources release", with a repository secret `LIBRARY_PUBLISH_TOKEN` equal to the service's:
  ```yaml
      - name: Publish as a shared library
        if: steps.build.outputs.checksum != steps.release.outputs.checksum
        working-directory: app/apps/server
        env:
          CHURCH_HUB_SYNC_URL: ${{ vars.BACKEND_PUBLIC_URL }}
          LIBRARY_PUBLISH_TOKEN: ${{ secrets.LIBRARY_PUBLISH_TOKEN }}
        run: bun scripts/publish-library.ts "$RUNNER_TEMP/archive/resurse-crestine.chsongs" resurse-crestine
  ```
- **Featured list**: the backend's admins choose, in the admin panel's *Featured sources* tab, which published libraries every app offers (`libraries/featured.json`). Apps read it at start and twice a day and keep the last copy next to their database. A source it names replaces the built-in source with the same id (`resurse-crestine` keeps its id, so songs imported from it stay linked); built-in sources it does not name stay.
- **Offline**: the desktop build (`build:apps`) runs `scripts/bundle-song-libraries.ts`, which copies the featured list and each library's manifest and shards into `app/tauri/resources/song-libraries` (a Tauri resource). With no internet, the app takes the list and the libraries' files from that copy (`fetchLink` falls back to it), so their songs can be imported; online, they update from the bucket.
