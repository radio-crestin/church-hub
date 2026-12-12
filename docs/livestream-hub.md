# Livestream hub: sources, HLS to S3, live events, webhooks

Church Hub can be the hub of the livestream: the video comes from OBS or a camera, and goes to YouTube and, as HLS, to an S3 bucket. Each stream gets subtitles of what the screens show and a JSONL of everything that happened. Webhooks tell other systems the same events.

## The pieces and their contracts

| Piece | Where | Contract |
| --- | --- | --- |
| Stream session | `app/apps/server/src/service/livestream/stream-session/` | One `StreamSession` per Start…Stop. `stream-control` starts and ends it. Listeners (`onStreamSession`) run synchronously on `started`, `updated` and `ended`. Its `folder` (`2026-12-13_10-00_<id>`) names the stream locally (`<data>/streams/<folder>/`) and in S3 (`<prefix>/<folder>/`). |
| Live events | `app/apps/server/src/service/live-events/` | `onLiveEvent(listener)` gets every `LiveEvent` (`types.ts`): the event's name, the stream (YouTube URL, title, HLS URL, offset), what the presentation holds (`LiveContent`: song id and slide, verses, announcement, media) and the screens' state (presenting, blanked, OBS scene). The names are in `LIVE_EVENT_NAMES`. Listeners must return at once and queue slow work. |
| Stream engine | `service/livestream/stream-engine/` (bundled ffmpeg) | Sources `obs-direct` (today's flow), `obs-relay` (OBS → RTMP ingest → ffmpeg) and `camera` (ffmpeg capture, hardware encoder first). It pushes to YouTube's ingestion URL and writes the local HLS (below). |
| HLS uploader | `service/livestream/hls/` | Watches the session's local HLS folder. Uploads each segment and playlist to S3 as it appears, adds the WebVTT subtitles rendition and the master playlist, writes `metadata/events.jsonl`, and sets `hlsUrl` on the session. |
| Webhooks | `service/webhooks/` | Each webhook has a URL and a secret (both sealed on the PC) and the events it receives. Each event is a signed `POST` of the `LiveEvent`: the format, delivery and signature are in [webhooks.md](webhooks.md). |

### Local HLS folder (stream engine → HLS uploader)

`hlsDirOf(session)` = `<data>/streams/<folder>/hls/`, where ffmpeg writes:

- `index.m3u8`: an EVENT playlist (`hls_playlist_type event`) with `EXT-X-PROGRAM-DATE-TIME` on its segments (`hls_flags program_date_time+temp_file`). It ends with `EXT-X-ENDLIST` once the stream stops.
- `segment_00000.ts`, `segment_00001.ts`, …: MPEG-TS, about 4 s each. A segment is complete once the playlist lists it.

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

- **Every source** (`obs-direct` too): `metadata/events.jsonl` (every live event of the stream, written whole at most every 2 s; a copy stays in `<data>/streams/<folder>/metadata/`) and, once it stops, `subtitles/full.vtt` (a copy stays in `<data>/streams/<folder>/subtitles/`), which YouTube takes as the video's subtitles.
- **Video:** `obs-relay` and `camera` streams get their HLS URL on the session before `stream.started` goes out. Any stream whose local `hls/index.m3u8` appears gets the video path: each segment goes up (`Cache-Control: public, max-age=31536000, immutable`), then its WebVTT segment, then the playlists (`no-cache`), which never list a segment not yet in the bucket; the master playlist follows the first segment. A source that announced no video gets its HLS URL when its playlist appears. Uploaded segments leave this PC; the `hls/` folder goes once the stream is done.
- **Subtitles:** each WebVTT segment covers its video segment's window (EXT-X-PROGRAM-DATE-TIME + EXTINF) with `X-TIMESTAMP-MAP=MPEGTS:<first video PTS>,LOCAL:00:00:00.000`; a cue is `content.text` while `content.visible`.
- **Order and failures:** one queue per stream, strictly in order. When S3 fails, the segments wait here and the next try waits longer (up to 10 s); they catch up in order once it answers. After Stop it waits up to 15 s for the engine's EXT-X-ENDLIST.
