# Livestream hub: sources, HLS to S3, live events, webhooks

Church Hub can be the hub of the livestream: the video comes from OBS or a camera, and goes to YouTube and, as HLS, to an S3 bucket. Each stream gets subtitles of what the screens show and a JSONL of everything that happened. Webhooks tell other systems the same events.

## The pieces and their contracts

| Piece | Where | Contract |
| --- | --- | --- |
| Stream session | `app/apps/server/src/service/livestream/stream-session/` | One `StreamSession` per Start…Stop. `stream-control` starts and ends it. Listeners (`onStreamSession`) run synchronously on `started`, `updated` and `ended`. Its `folder` (`2026-12-13_10-00_<id>`) names the stream locally (`<data>/streams/<folder>/`) and in S3 (`<prefix>/<folder>/`). |
| Live events | `app/apps/server/src/service/live-events/` | `onLiveEvent(listener)` gets every `LiveEvent` (`types.ts`): the event's name, the stream (YouTube URL, title, HLS URL, offset), what the presentation holds (`LiveContent`: song id and slide, verses, announcement, media) and the screens' state (presenting, blanked, OBS scene). The names are in `LIVE_EVENT_NAMES`. Listeners must return at once and queue slow work. |
| Stream engine | `service/livestream/stream-engine/` (bundled ffmpeg) | Sources `obs-direct` (today's flow), `obs-relay` (OBS → SRT ingest, the key as passphrase → ffmpeg) and `camera` (ffmpeg capture, hardware encoder first). It pushes to YouTube's ingestion URL and writes the local HLS (below). |
| HLS uploader | `service/livestream/hls/` | Watches the session's local HLS folder. Uploads each segment and playlist to S3 as it appears, adds the WebVTT subtitles rendition and the master playlist, writes `metadata/events.jsonl`, and sets `hlsUrl` on the session. |
| Webhooks | `service/webhooks/` | Each webhook has a URL and a secret (both sealed on the PC) and the events it receives. Each event is a signed `POST` of the `LiveEvent`: the format, delivery and signature are in [webhooks.md](webhooks.md). |

### Stream engine: OBS, YouTube, Stop and quit

- **OBS → Church Hub** needs OBS 28 or newer (read with obs-websocket's `GetVersion`): the Stream source page says so, and Set up OBS refuses an older one. OBS streams SRT to `srt://<address>:<port>?mode=caller&passphrase=<ingest key>&…`; the passphrase shows in OBS's Server field.
- **Church Hub's URL in OBS is recognised by its passphrase**, a key Church Hub gave out (the current one or one of the last 20, sealed in `server_secrets`), whatever address it names: an OBS on another computer keeps an address that may have changed. A new key, port or address reaches such an OBS without asking; any other destination, an SRT one too, changes only after the user agrees.
- **OBS's own destination** is kept (sealed) when Set up OBS replaces it: the first one only, until Restore gives it back, and never a Church Hub one.
- **Before a start**, where OBS sends must fit the source: `obs-relay` while OBS sends elsewhere, or `obs-direct` while it still sends to Church Hub, is refused (`errorCode` on the `stream_start_progress` message), and the page offers the Stream source page to fix it. With OBS not connected, nothing is checked.
- **YouTube gets RTMPS only** (`cdn.ingestionInfo.rtmpsIngestionAddress`): over plain RTMP its stream key would cross the network readable. The macOS and Linux FFmpeg builds use OpenSSL and get the OS's CA bundle (`SSL_CERT_FILE`); Windows' uses Schannel and the system store.
- **Stop cancels a start** at its next step, the countdown and a camera waiting for its first picture included, and ends what it began. A start that fails or is cancelled leaves no FFmpeg.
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
  metadata/events.jsonl      one LiveEvent per line, in order
```

The HLS URL is `<public base URL>/<prefix>/<folder>/index.m3u8`.

What the HLS uploader writes, while Settings › Live Stream › HLS & S3 is on (`GET /api/livestream/hls/status` and the `hls_status` WebSocket message tell how it keeps up):

- **Every source** (`obs-direct` too): `metadata/events.jsonl`, every live event of the stream. The copy in `<data>/streams/<folder>/metadata/` is written every 2 s; the bucket's goes up whole every 30 s while the stream runs (never ahead of a waiting segment) and at the end. Once it stops, `subtitles/full.vtt` (also kept in `<data>/streams/<folder>/subtitles/`), timed from `stream.started`, the 0:00 of the YouTube video, which takes it as its subtitles.
- **Video:** `obs-relay` and `camera` streams get their HLS URL on the session before `stream.started` goes out. Any stream whose local `hls/index.m3u8` appears gets the video path: each segment goes up (`Cache-Control: public, max-age=31536000, immutable`), then its WebVTT segment, then the playlists (`no-cache`), which never list a segment not yet in the bucket; the master playlist follows the first segment and states the measured peak bandwidth plus 20 %, rewritten whenever the peak passes it. A source that announced no video gets its HLS URL when its playlist appears. Uploaded segments leave this PC; the `hls/` folder goes once every segment it lists is up (a locked file is only a warning).
- **Subtitles:** each WebVTT segment covers its video segment's window (EXT-X-PROGRAM-DATE-TIME + EXTINF); a cue is `content.text` while `content.visible`. Its `X-TIMESTAMP-MAP=MPEGTS:<pts>,LOCAL:<start>` names the first video PTS of its run and that run's start on the playlist's timeline: a run starts at the first segment and at each EXT-X-DISCONTINUITY (the engine restarted, its timestamps with it).
- **Order and failures:** one queue per stream, strictly in order. When S3 fails, the segments wait here and the next try waits longer (up to 10 s), taking keys saved meanwhile for the same endpoint, bucket and folder; they catch up in order once it answers, the playlists going up every few segments meanwhile. After Stop it finishes once the engine's playlist ends (EXT-X-ENDLIST) with every segment up, or after 15 s with no new segment.
- **Restarts:** each stream folder keeps its upload's progress in `hls-upload.json`. At start, Church Hub finishes every upload a crash or a restart cut short (what is left, the ended playlists, events.jsonl from the copy here, full.vtt), while HLS & S3 is on and points at the same endpoint, bucket and folder.

Known limits:

- **The stream keys are on FFmpeg's command line:** the SRT passphrase in the listener URL, YouTube's stream key in the RTMPS URL. FFmpeg 9.1 reads neither from a file (`-/` loads only FFmpeg's own options, not `-i` or protocol options), so another user signed in to the same computer can see them with `ps` on macOS and Linux. Church Hub never logs them.

- **The subtitles lead the picture** by the ingest latency: a cue is timed when the screens changed, the video segment's EXT-X-PROGRAM-DATE-TIME when the engine received its frames, which left the camera or OBS a moment earlier.
- **The HLS URL is announced before its first segment exists:** webhooks and events carry it from `stream.started`, and it answers 404 until the first segment and the master playlist are up, a few seconds later.

