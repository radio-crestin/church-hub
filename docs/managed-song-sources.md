# Managed song sources
How Church Hub computes its own song sources (Resurse Creștine and Cântări Creștine) and publishes them to this repository's `song-sources` GitHub release, where the app reads them.
Open it to trigger a run, check what a run published, or add another managed source.

## What runs
- `.github/workflows/resurse-crestine-archive.yml`, daily at 03:17 UTC and on demand:
  1. builds the archive from resursecrestine.ro (`app/apps/server/scripts/build-resurse-crestine-archive.ts`);
  2. reads the release's `resurse-crestine.chsongs.sha256`;
  3. when the new bundle's checksum differs, uploads the three files to the release (`gh release upload --clobber`).
- `.github/workflows/cantari-crestine-archive.yml`, daily at 03:47 UTC and on demand: the same steps for every song on cantaricrestine.ro (`build-cantari-crestine-archive.ts`), below.
- Permissions: each workflow's default token is `contents: read`; only the `rebuild` job gets `contents: write`, which uploading release assets needs. The checkout keeps no credentials (`persist-credentials: false`). No other secret or variable is used.

## What the release holds
```
resurse-crestine.chsongs          the song bundle (a ZIP: manifest.json plus one OpenSong file per song)
resurse-crestine-opensong.zip     the same bytes, for other programs
resurse-crestine.chsongs.sha256   the bundle's checksum: the `checksum` in its manifest.json
```
and the same three for `cantari-crestine`, and for `bcev-baicoi`, a built-in source read and checked the same way (published once; no workflow updates it). Its `laudele-domnului` and `pe-drumul-credintei` files are old copies no version reads.

## Cântări Creștine: all of cantaricrestine.ro
- **Reading the site**: its API gives 5,000 songs a page, so the whole site (31,410 songs in December 2026) is 7 requests, 2 seconds apart, once a day, from this one job: the apps never call the site. When a page fails, the songs read are not as many as the site says it has, or there are fewer than `CANTARI_CRESTINE_MIN_SONGS` (28,000), the script stops and writes nothing, so the published copy stays.
- **What a song carries**: the site's own id, its number, and its book or theme by the site's symbol (`scripts/cantari-crestine/siteCollections.ts`; a book the site adds later comes with the API's name for it, without diacritics, until it is listed there). A song in "Diverse" has neither. Songs without lyrics are left out.
- **`catalogue: true`** in its config: the songs are picked one by one or by book and theme in Song discovery. A sync never adds them on its own, they are not ticked at first, and a song the library has only under the same name is offered as similar, not hidden. Imported songs are tagged with their book or theme, which the library filters by.
- **`replaces`**: it took the place of the `laudele-domnului` and `pe-drumul-credintei` sources. At each check, library songs linked to those are linked to it (the same site ids), so they are never offered again.
- **Terms**: free to view, copy and distribute, never to sell (cantaricrestine.ro/termeni-si-conditii.php); `terms` in the config shows them in Song discovery.
- **Before the first release that has this source**, run its workflow once: until the release holds `cantari-crestine.chsongs`, the app shows the source with a download error.

## How the app reads it
- The source's config (`app/apps/server/src/service/song-sources/built-in/resurse-crestine.json`) has the release file as its `url`.
- To see whether the songs changed, the server reads only the `.sha256` (`readSourceChecksum.ts`).
- To read the songs it downloads the `.chsongs` and refuses it unless every ZIP entry matches its CRC-32 and the manifest's checksum equals the `.sha256` (`downloadSongFile.ts`): a damaged download, an upload caught half-way or a stale copy fails the check (and is tried again at the next one) instead of importing.
- `CHURCH_HUB_SONG_SOURCES_RELEASE_URL` points the built-in sources at another release (a fork's, or the e2e suite's stand-in, `e2e/song-sources-release.api.spec.ts`).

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
2. Give it a workflow like `resurse-crestine-archive.yml`, with the same permissions, uploading to the `song-sources` release.
3. Add its config in `app/apps/server/src/service/song-sources/built-in/`, with the release file as its `url`, and list it in `builtInSongSources.ts`.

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
