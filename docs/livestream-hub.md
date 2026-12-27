# Livestream hub: sources, HLS to S3, watch pages, live events, webhooks

Church Hub can be the hub of the livestream: the video comes from OBS or a camera, and goes to YouTube and, as HLS, to the church's own S3 bucket, from where its watch page on hub.radiocrestin.ro plays it. Each stream gets subtitles of what the screens show and a JSONL of everything that happened. Webhooks tell other systems the same events.

## The pieces and their contracts

| Piece | Where | Contract |
| --- | --- | --- |
| Stream session | `app/apps/server/src/service/livestream/stream-session/` | One `StreamSession` per Start…Stop. `stream-control` starts and ends it. Listeners (`onStreamSession`) run synchronously on `started`, `updated` and `ended`. Its `folder` (`2026-12-13_10-00_<id>`, the id 128 random bits: one public address never leads to the church's other videos) names the stream locally (`<data>/streams/<folder>/`) and in S3 (`<prefix>/<folder>/`). |
| Live events | `app/apps/server/src/service/live-events/` | `onLiveEvent(listener)` gets every `LiveEvent` (`types.ts`): the event's name, the stream (YouTube URL, title, HLS URL, offset), what the presentation holds (`LiveContent`: song id and slide, verses, announcement, media) and the screens' state (presenting, blanked, OBS scene). The names are in `LIVE_EVENT_NAMES`. Listeners must return at once and queue slow work. |
| Stream engine | `service/livestream/stream-engine/` (bundled ffmpeg) | Sources `obs-direct` (today's flow), `obs-relay` (OBS → SRT ingest, the key as passphrase → ffmpeg) and `camera` (ffmpeg capture, hardware encoder first). It pushes to YouTube's ingestion URL and writes the local HLS (below). |
| HLS uploader | `service/livestream/hls/` | Watches the session's local HLS folder. Uploads each segment and playlist to S3 as it appears, adds the WebVTT subtitles rendition and the master playlist, writes `metadata/events.jsonl`, and sets `hlsUrl` on the session. |
| Video publisher | `service/church-videos/` | Publishes each stream that has an HLS URL on the hub: sets `watchUrl` on the session, and tells the hub the title, the picture and the end ([Watch pages](#watch-pages)). |
| Webhooks | `service/webhooks/` | Each webhook has a URL and a secret (both sealed on the PC) and the events it receives. Each event is a signed `POST` of the `LiveEvent`: the format, delivery and signature are in [webhooks.md](webhooks.md). |

### Stream engine: OBS, YouTube, Stop and quit

- **OBS → Church Hub** needs OBS 28 or newer (read with obs-websocket's `GetVersion`): the Stream source page says so, and Set up OBS refuses an older one. OBS streams SRT to `srt://<address>:<port>?mode=caller&passphrase=<ingest key>&…`; the passphrase shows in OBS's Server field.
- **Church Hub's URL in OBS is recognised by its passphrase**, a key Church Hub gave out (the current one or one of the last 20, sealed in `server_secrets`), whatever address it names: an OBS on another computer keeps an address that may have changed. A new key, port or address reaches such an OBS without asking; any other destination, an SRT one too, changes only after the user agrees.
- **OBS's own destination** is kept (sealed) when Set up OBS replaces it: the first one only, until Restore gives it back, and never a Church Hub one.
- **Before a start**, where OBS sends must fit the source: `obs-relay` while OBS sends elsewhere, or `obs-direct` while it still sends to Church Hub, is refused (`errorCode` on the `stream_start_progress` message), and the page offers the Stream source page to fix it. With OBS not connected, nothing is checked.
- **OBS's stream that does not come in** gets a `problem` in the engine's status (`obs-relay/relayProblem.ts`, `obs-relay/obsAttempts.ts`), which the Live Stream page says in its own words, with what to do: `wrong-key` (turned away by SRT's handshake), `keeps-dropping` (3 breaks within 2 minutes), and, with no livestream running, `not-started` or `still-on-church-hub` (OBS, connected over obs-websocket, tried to stream here in the last 10 minutes; OBS itself only says to check the stream key). An OBS set up by hand and not connected can't be seen trying.
- **An OBS that reconnects still streams** (`isStreaming`), as its `GetStreamStatus` says, though its `StreamStateChanged` event calls it inactive: Stop ends it, Start begins it anew, and it is stopped before its settings change, which OBS refuses while it streams.
- **The bundled FFmpeg's libsrt** must work with the one in churches' OBS (OBS 32 has 1.5.2). libsrt's master from 2026-11-10 on does not: it ends the connection of any peer older than 1.5.4 after 3 s. `apps/server/scripts/ffmpeg-builds.ts` says which build is pinned and why; before a newer one, stream from an OBS with such a libsrt for a minute.
- **YouTube gets RTMPS only** (`cdn.ingestionInfo.rtmpsIngestionAddress`): over plain RTMP its stream key would cross the network readable. The macOS and Linux FFmpeg builds use OpenSSL and get the OS's CA bundle (`SSL_CERT_FILE`); Windows' uses Schannel and the system store.
- **Stop cancels a start** at its next step, the countdown and a camera waiting for its first picture included, and ends what it began. A start that fails or is cancelled leaves no FFmpeg.
- **A camera stream that doesn't start, or stops by itself**, gets a `problem` (`stream-engine/capture-problem/`): the chosen camera, then the microphone, is looked up and opened alone, and the pages say in their own words which one it is, why (another program uses it, unplugged, not allowed, silent) and what to do. OBS is named when it has that camera among its sources. Both open: a general message. FFmpeg's own words are for the log, `error` in the status and the `stream.failed` webhook. Saving the source or its settings clears the error.
- **FFmpeg on macOS** is signed with the camera and microphone entitlements only: [macos-signing.md](macos-signing.md).
- **Quitting the app** ends a relay or camera stream properly: the shell writes `SIDECAR SHUTDOWN` to the sidecar's stdin and waits up to 15 s; the sidecar stops the stream (playlist ended, YouTube broadcast ended) within 10 s, then exits. OBS's own stream to YouTube goes on.

### Local HLS folder (stream engine → HLS uploader)

`hlsDirOf(session)` = `<data>/streams/<folder>/hls/`, where ffmpeg writes:

- `index.m3u8`: an EVENT playlist (`hls_playlist_type event`) with `EXT-X-PROGRAM-DATE-TIME` on its segments (`hls_flags program_date_time+temp_file`). It ends with `EXT-X-ENDLIST` once the stream stops.
- `segment_00000.ts`, `segment_00001.ts`, …: MPEG-TS, about 4 s each. A segment is complete once the playlist lists it.
- When FFmpeg starts again mid-stream (a crash, OBS back), the same playlist goes on (`append_list`): the next segment takes the next number, never a name already listed, after one `EXT-X-DISCONTINUITY` per restart. So the uploader never overwrites a segment already in the bucket.

### S3 layout of one stream

```
<prefix>/<folder>/
  index.m3u8                 master: the video plus the subtitles rendition
  video/index.m3u8           video/segment_00000.ts …
  subtitles/index.m3u8       subtitles/segment_00000.vtt … (the text on screen)
  subtitles/full.vtt         the whole stream's text on screen, timed from Start
  poster-3.jpg               the video's picture on its page and lists, from about 12 s in
  poster-150.jpg             the one that takes its place, from about 10 min in
  metadata/events.jsonl      one LiveEvent per line, in order
```

The HLS URL is `<public base URL>/<prefix>/<folder>/index.m3u8`.

The public base URL is the bucket's public address (`service/s3-storage/`, `features/s3-storage/` in the client):

- **Filled in** from the S3 address and the bucket (`<endpoint>/<bucket>`, where the files are written: Hetzner, AWS S3, MinIO) until the user gives one of their own, such as a CDN. Cloudflare R2's S3 address opens nothing publicly: the form says where Cloudflare shows the bucket's own.
- **Checked** by the storage test, which each save runs too: a tiny file with a random text must read back from it. When it doesn't, the likely right addresses are tried and the one that opens is offered (`wrong_address`, `publicAddress` in the test's answer).
- **Corrected later,** for the same endpoint and bucket, it corrects the streams that already ran: the last stream's link, a running upload's, and the watch pages of their videos (published again only when the new address opens, and checked again for listing). A new address that opens nothing never takes the place of one that plays, so a typing mistake during a livestream leaves people watching.

What the HLS uploader writes, while Settings › Live Stream › HLS & S3 is on (`GET /api/livestream/hls/status` and the `hls_status` WebSocket message tell how it keeps up):

- **Every source** (`obs-direct` too): `metadata/events.jsonl`, every live event of the stream. The copy in `<data>/streams/<folder>/metadata/` is written every 2 s; the bucket's goes up whole every 30 s while the stream runs (never ahead of a waiting segment) and at the end. Once it stops, `subtitles/full.vtt` (also kept in `<data>/streams/<folder>/subtitles/`), timed from `stream.started`, the 0:00 of the YouTube video, which takes it as its subtitles.
- **Video:** `obs-relay` and `camera` streams get their HLS URL on the session before `stream.started` goes out. Any stream whose local `hls/index.m3u8` appears gets the video path: each segment goes up (`Cache-Control: public, max-age=31536000, immutable`), then its WebVTT segment, then the playlists (`no-cache`), which never list a segment not yet in the bucket; the master playlist follows the first segment and states the measured peak bandwidth plus 20 %, rewritten whenever the peak passes it. A source that announced no video gets its HLS URL when its playlist appears. Uploaded segments leave this PC; the `hls/` folder goes once every segment it lists is up (a locked file is only a warning).
- **Subtitles:** each WebVTT segment covers its video segment's window (EXT-X-PROGRAM-DATE-TIME + EXTINF); a cue is `content.text` while `content.visible`. Its `X-TIMESTAMP-MAP=MPEGTS:<pts>,LOCAL:<start>` names the first video PTS of its run and that run's start on the playlist's timeline: a run starts at the first segment and at each EXT-X-DISCONTINUITY (the engine restarted, its timestamps with it).
- **Order and failures:** one queue per stream, strictly in order. When S3 fails, the segments wait here and the next try waits longer (up to 10 s), taking keys saved meanwhile for the same endpoint, bucket and folder; they catch up in order once it answers, the playlists going up every few segments meanwhile. After Stop it finishes once the engine's playlist ends (EXT-X-ENDLIST) with every segment up, or after 15 s with no new segment.
- **Restarts:** each stream folder keeps its upload's progress in `hls-upload.json`. At start, Church Hub finishes every upload a crash or a restart cut short (what is left, the ended playlists, events.jsonl from the copy here, full.vtt), while HLS & S3 is on and points at the same endpoint, bucket and folder.

### Watch pages

Every livestream with video in the church's storage has a page on the hub, live and afterwards. **The hub stores and passes no video:** the pages play the HLS URL straight from the church's bucket.

| Address on the hub | Who opens it | What |
| --- | --- | --- |
| `/live/<id>` | anyone with the address | the player, the title, Share and Embed |
| `/embed/<id>` | any website, in an iframe (the only page others may frame) | the player alone |
| `/videos#t=<token>` | whoever has the church's current secret link | all its videos, a new one pushed as it starts |

- **Publishing:** the church PC makes the video's id (128 random bits, apart from the folder's) and sends the hub its title, times, HLS URL and picture (`PUT /sync/churches/:id/videos/:videoId`) at the start and at each change. What the hub hasn't got waits in the stream's folder (`video.json`) and is sent again, across restarts. Without the cloud nothing is published and there is no watch address.
- **Following:** a page listens to the hub's server-sent events (`/videos/:id/events`, `/video-page/events`), so the end of a livestream, a new video, a removed one or a replaced secret link shows at once.
- **The bucket lets the pages read it** by a CORS rule for the hub's origin. Church Hub adds it, next to the bucket's own rules, when the storage is tested and when a stream starts (`allowReadsFrom`); a key that may not change the rules is told which one to add by hand (`watchPage` in the test's answer).
- **A long list** opens with its newest videos, on the secret page and on the Videos page; the older ones come when asked for.
- **A bucket that lists its files** to anyone would lead from one video's address to all the others. The PC asks for a listing in every way a visitor with one address could: each folder of it as the bucket, plainly and for each folder below (MinIO's "public folder" lists only when asked for that folder). Its videos wait here, off the hub, and the Live Stream page says why (`watchProblem`); while a stream runs the bucket is looked at again every 15 seconds, and the watch address appears once the listing is off. The storage test says it too.
- **Storage** is the church's own S3. A church without any can ask us for it (`POST …/storage-request`): the request shows in the admin panel (Storage) and goes out as an email to the admin; once a bucket is made for them, mark it done there.
- **Removing a video** takes it off the hub for good; its files stay in the church's bucket.
- **`obs-direct` has no video to show:** OBS sends it past Church Hub. The Live Stream page says so and links to the source page.

In code: the hub's side is `churchhub-backend/src/churchVideos/`, the pages and the player `app/apps/client/src/features/church-videos/`. Who may read what: [cloud-data-access.md](cloud-data-access.md).

Known limits:

- **The stream keys are on FFmpeg's command line:** the SRT passphrase in the listener URL, YouTube's stream key in the RTMPS URL. FFmpeg reads neither from a file (`-/` loads only FFmpeg's own options, not `-i` or protocol options), so another user signed in to the same computer can see them with `ps` on macOS and Linux. Church Hub never logs them.

- **The subtitles lead the picture** by the ingest latency: a cue is timed when the screens changed, the video segment's EXT-X-PROGRAM-DATE-TIME when the engine received its frames, which left the camera or OBS a moment earlier.
- **The HLS URL is announced before its first segment exists:** webhooks and events carry it from `stream.started`, and it answers 404 until the first segment and the master playlist are up, a few seconds later.

