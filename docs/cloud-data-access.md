# Cloud data access
Who can read what a church keeps in Church Hub's cloud, and how each grant is given and taken back. Open it before you add anything a church stores or publishes in the cloud, or a way to read it (a share, a public page).

## The rule
A church's data is read only with a capability made for that purpose, never by knowing where the church keeps the rest:

- **Its devices** read the synced library; nobody else.
- **A share** opens exactly what it shares, under its own random id, and nothing else of the church.
- **Public** is only what the church chose to publish, as its own copy.
- **Taking a grant back** works at once: the next read fails.

No identifier that appears in a link or a public file (a church id, a share id, a song id) is enough to read anything else. The bucket is never listable by anyone but the service.

## The capabilities
| Who | Holds | Reads | Given by | Taken back by |
|---|---|---|---|---|
| A church's device (its PC, a joined phone) | a device token (`chs_…`), stored by the service only as an HMAC | the service's API for its church; the read path | the church PC (`POST …/devices`), the join QR code | revoking the device, or deactivating or removing its user: 401 on the next call |
| The church's PC | the read path `churches/<churchId>-<pathSecret>/` (256-bit secret), told to no other device | the whole synced library (head.json, snapshot, segments, media, Bibles), from the bucket | `GET /sync/churches/:id/path`, `POST …/changes` | every revocation moves the library to a new path secret and deletes what the old prefix held |
| A joined phone or browser | its own read address `/sync/read/<churchId>/<deviceId>/<signature>/`, an HMAC only the service makes | the same files through the service, cut to what its user may open **now** (below) | the join link, `GET /sync/churches/:id/path` | revoking the device, or deactivating or removing its user: 404 on the next read. A right taken away: its rows stop at once, and the device drops the copies it had |
| The church's owner | a sign-in with Google, Apple or an email code, by its verified email (owner ticket, 1 h) | the owner routes: recover, reset, transfer | `/sync/owner/sign-in` | signing out; `…/reset` revokes every device and moves the path |
| A signed-in browser | better-auth's encrypted session cookie, scoped to the base's routes (30 days from the sign-in; a super admin's 12 h), nothing kept server-side but the account's session generation | fresh member tickets (`chm_`, an hour) for the member routes | any sign-in in that browser | signing out, deleting the account or Apple's consent-revoked moves the account's generation: every browser's session ends at once |
| Anyone with a song link | the link id: 128 random bits, one per share | that one song, from the service (`GET /sync/song-links/:id`), never from the bucket | `PUT /sync/churches/:id/song-links/:songUuid` | `DELETE` of the same: 404 at once (answers are `no-store`); sharing again makes a new link |
| Anyone with a library share | the share's source id (random) | `libraries/<sourceId>/` (manifest and shards) | the church's PC (`PUT /sync/libraries/:sourceId/…`, `songs.edit`) | `DELETE /sync/libraries/:sourceId`: the manifest, shards and owner record are deleted |
| Anyone with a livestream video's address | the video's id: 128 random bits, one per livestream | that one video's title, times, picture, HLS address and the church's name (`GET /videos/:id`), never the church id or another video | the church PC, for each livestream with video in the church's storage (`PUT /sync/churches/:id/videos/:videoId`, `livestream.use`) | `DELETE` of the same: 404 at once, for its embeds too, and open pages close; the files stay in the church's own bucket |
| Whoever has the church's secret page link | the page token (`vp_…`, 256 random bits), in the link's fragment and sent as a Bearer header, so it is in no server's log | the list of the church's videos, live (`GET /video-page/events`; its older ones: `GET /video-page/videos`) | `POST /sync/churches/:id/video-page` (`livestream.use`); one link at a time | replacing or turning it off: 401 at once, and the pages it opened close |
| Everyone | the catalog | only the shares the church listed | a share with `listed: true` | unlisting or deleting it |
| A Church Hub Cloud backup account | its Google sign-in (access 1 h, refresh 180 d) | its own backups, through presigned URLs (5-15 min) | `/backup/sign-in` | signing out ends the session; deleting the account deletes everything |

**What a joined device reads** (`churchhub-backend/src/sync/read/`). The service opens each part of the library by the permission the app's own pages ask for it (`readView.ts`): songs with `songs.view`, the Bible with `bible.view`, programs with `programs.view` (and, without the song list, the songs in them); their entries' notes and what their blank screens say only with `programs.edit` or `control_room.control`, music, settings, people, screens, the live state and chat with theirs. A super admin reads it whole. Everyone else sees other people by name only. Each part's rows are left out of the snapshot, the segments, the versions and the list of deletions alike. When what a user may read changes, `head.json` names another `view` and the device starts over from the snapshot, dropping what it may no longer see. Add a synced table: say in `readableRow.ts` which part it belongs to, or no device but a super admin's gets it.

What none of them reveals:
- A song link's page holds the song, its uuid and a `churchMatch` hash (below), not the church id.
- A new library share's source id is random (`lib_…`); the service keeps which church owns it in its private store. Shares made by released apps keep their `<churchId>-<random>` ids.
- The church's states, owners, song links and share owners live in the service's private store (`sync-state/`, `sync-owners/`, `song-links/`, `library-owners/`, `church-videos/`), never under a public prefix.

**Opening a shared song in the app.** A device joined to the church that shared a song opens it in the app instead of the public page. The page gets `churchMatch = SHA-256("song-link-church:" + churchId + ":" + linkId)` and the device compares it with its own church id; nobody learns the church id from the page.

## The bucket
- One public prefix per kind of capability: `churches/` (each church's own read path, its PC's) and `libraries/` (shares). Anonymous `GetObject` only, never `ListBucket`; everything else is private (states, backups, song links, owners, and `uploads/`: a gallery upload's presigned URL points there, never at the church's read path, until the service has checked the file and moved it).
- Objects named by content hash (snapshots, segments, shards, media) are immutable and cached a year: whoever read one keeps it, as they would a download. Names that change meaning (`head.json`, manifests, the catalog) are `no-cache` or cached a minute.

## Public content (extension point)
A church makes content public by publishing a copy of it, never by opening its read path. The building blocks above already do this for songs: a library share is a chosen set of songs, published under its own random id, revocable at once.

A church's public page plugs in as one more grant of the same kind:

1. **What is public**: a list of the church's shares (today song libraries; a Bible share would be the same shape: its own id, manifest and shards under `libraries/`), chosen by the church's owner or a user with the permission that manages it.
2. **The grant**: one private record per church, `public-profiles/<churchId>.json` in the service's private store: `{ slug, name, sources: [sourceId…], updatedAt }`, written only by that church's devices with the managing permission. The service checks that each source id belongs to the church (`library-owners/`, or the legacy prefix) before it accepts it.
3. **The public read**: `GET /public/<slug>` answers the profile (name, and each source's name and manifest URL) from the slug index `public-slugs/<slug>.json` → church id; the page then reads the manifests and shards like any share. Answers are `no-store`.
4. **Taking it back**: removing a source from the profile, or deleting the profile, takes it off the page at once; deleting the share deletes its files.

A public page never names the church id or the read path, and nothing on it opens anything the church did not list.
