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
  metadata/events.jsonl      one LiveEvent per line, in order
```

The HLS URL is `<public base URL>/<prefix>/<folder>/index.m3u8`.
