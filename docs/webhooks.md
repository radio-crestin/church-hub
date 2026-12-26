# Church Hub webhooks: the payload format

What Church Hub sends to a webhook, field by field, and how a receiver checks and handles it. Open it when you build a system that receives Church Hub's webhooks or reads a stream's `metadata/events.jsonl`.

The types in `app/apps/server/src/service/live-events/types.ts` are the source of truth; this page explains them. The same format is in the API docs (`/api/docs` on the church PC, under Webhooks › live-event). How the pieces fit together: [livestream-hub.md](livestream-hub.md).

## The request

Each event a webhook picked in Settings › Webhooks is one `POST` to its URL:

| Header | Value |
| --- | --- |
| `Content-Type` | `application/json` |
| `User-Agent` | `ChurchHub-Webhooks/1` |
| `X-ChurchHub-Event` | the event's name, as in the body: `song.shown` |
| `X-ChurchHub-Delivery` | the event's `id`: the same on every retry and in every webhook |
| `X-ChurchHub-Signature` | `sha256=<hex>`: the HMAC-SHA256 of the raw body, keyed with the webhook's signing secret. Absent when the webhook has no secret. |

The body is one `LiveEvent` (below) as JSON, UTF-8.

The URL may carry a token (Slack, Discord and Zapier URLs do, in the path or the query) or a `user:password@`. Church Hub keeps it sealed on the PC like a password, shows only its scheme and host, and never puts it in a cloud or Google Drive backup. Link-local addresses (169.254.0.0/16, fe80::/10, where clouds serve their instance metadata) are refused, when the URL is saved and again before each delivery, wherever its name resolves to; the delivery then connects to the address it checked (the name stays in `Host` and in the TLS certificate check). Addresses on the church's network and on the PC itself are allowed.

## Checking the signature

Compute the HMAC over the body exactly as received, before parsing it (re-serialized JSON differs), and compare in constant time.

Node:

```js
import { createHmac, timingSafeEqual } from 'node:crypto'

/** rawBody: the request's bytes (a Buffer), before any JSON parsing. */
function isFromChurchHub(rawBody, signatureHeader, secret) {
  const expected = Buffer.from(
    `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`,
  )
  const received = Buffer.from(signatureHeader ?? '')
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  )
}
```

Python:

```python
import hashlib
import hmac

def is_from_church_hub(raw_body: bytes, signature_header: str | None, secret: str) -> bool:
    expected = "sha256=" + hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header or "")
```

Refuse a request whose signature doesn't match. Without a secret nothing is signed: anyone who knows the URL can post to it.

A valid signature proves the body came from this Church Hub, not that it is new: someone who captured a request could send it again. To refuse replays, keep the `X-ChurchHub-Delivery` ids you have handled (a day's worth is plenty) and ignore one you have seen; retries need that anyway. You can also refuse an `occurredAt` older than a window you choose, but deliveries can be late (retries take up to about 70 seconds, and a backlog drains one event at a time), so a short window drops real events: prefer the ids.

## Delivery

- **Success:** any 2xx within 5 seconds. Answer first, then do slow work.
- **One attempt:** at most 10 seconds. Church Hub looks the name up (5 s at most) and tries its addresses, IPv4 first, 5 s each: after a refused connection, the next address; after no answer, an address of the other family (IPv6 or IPv4), in the time left.
- **Retries:** no answer (a timeout, a refused connection, an address not found, a TLS error), 429 or 5xx is tried again after 1 s, 5 s and 25 s: 4 attempts in all. Any other answer is final, 3xx included: redirects are not followed. Each retry uses the webhook as it is then: a new URL or secret at once; none once it is turned off, deleted, or no longer takes that event.
- **At least once:** an event can arrive twice (your 2xx was lost, or a retry crossed it). Deduplicate by `X-ChurchHub-Delivery` (the body's `id`).
- **Order:** each webhook has its own queue. Its events arrive one at a time, in the order they happened. A slow or failing webhook never delays another.
- **Backlog:** a webhook keeps at most 100 events waiting. A receiver down for a whole service loses the oldest. The queue lives in memory: events are sent while Church Hub runs on the church PC, and none are replayed after it restarts.
- **What the church sees:** each webhook's last 20 deliveries, in Settings › Webhooks: the time, the event, the HTTP status or why none came, and the attempts.

## The event (`LiveEvent`)

```
{ version, id, event, occurredAt, stream, content, screen, data? }
```

| Field | Type | Meaning |
| --- | --- | --- |
| `version` | `1` | The format's version (see Versioning). |
| `id` | string | `evt_<uuid>`. The same event in every webhook, every retry and `events.jsonl`. |
| `event` | string | Its name (see Events). |
| `occurredAt` | ISO time | When it happened, on the church PC's clock. |
| `stream` | object | The livestream it happened in. |
| `content` | object | What the presentation holds at that moment, and whether the screens show it. |
| `screen` | object | The screens' state at that moment. |
| `data` | object, optional | Extras of some events (see Events). |

### `stream`

All `null` (and `isLive: false`) when no livestream runs.

| Field | Type | Meaning |
| --- | --- | --- |
| `isLive` | boolean | A stream is running (Start pressed, not stopped yet). |
| `sessionId` | string | The stream's id: 32 hex characters (128 random bits). |
| `folder` | string | `2026-12-13_10-00_<sessionId>`: the stream's folder on the PC and in the S3 bucket. |
| `source` | string | `obs-direct` (OBS streams to YouTube), `obs-relay` (OBS → Church Hub → YouTube and HLS) or `camera` (Church Hub captures a camera). |
| `title` | string | The YouTube broadcast's title. |
| `youtubeUrl` | string | The broadcast's YouTube link. |
| `broadcastId` | string | The YouTube broadcast id. |
| `hlsUrl` | string | The public HLS master playlist (`<public base URL>/<prefix>/<folder>/index.m3u8`); `null` until the stream has one. |
| `startedAt` | ISO time | The stream's 0:00: when Start was pressed. |
| `offsetMs` | integer | Milliseconds from `startedAt` to this event: its place in the recording. |

### `content`

| Field | Type | Meaning |
| --- | --- | --- |
| `type` | string or `null` | The presentation's content type: `song`, `bible`, `bible_passage`, `versete_tineri`, `announcement`, `scene`, `screen_share`, `video`, `image`, `deck_slide`; `null` when nothing is loaded. |
| `kind` | string or `null` | What the events call it: `song`, `bible` (a verse, a passage, Versete tineri), `announcement` or `media` (scene, screen share, video, image, slides). |
| `key` | string or `null` | Opaque. Equal keys mean the same song, chapter, passage, announcement or media; don't parse it. |
| `position` | integer or `null` | The slide, verse or entry within it, from 0; `null` when it has none. |
| `visible` | boolean | On the screens now: presenting, not hidden, something loaded. |
| `text` | string | The plain text on screen: the song's slide or the verse; `''` for media. |
| `song` | object or `null` | When `kind` is `song`. |
| `bible` | object or `null` | When `kind` is `bible`. |
| `announcement` | object or `null` | `{ text }` when `kind` is `announcement`. |
| `media` | object or `null` | When `kind` is `media`. |

`content` is the presentation as it is now, even when the screens don't show it (`visible: false`): blanked, or presenting stopped with a song still loaded.

`song`:

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | integer | The song's id in this Church Hub. |
| `title` | string | Its title, as displayed. |
| `number` | string or `null` | Its songbook and number: `"PDC 19"`. |
| `musicalKey` | string or `null` | Its key line, as the song has it. |
| `slideIndex` | integer | The slide on screen, from 0. |
| `slideCount` | integer | Its slides. |
| `slideText` | string | The slide's plain text, lines separated by `\n`. |

`bible`:

| Field | Type | Meaning |
| --- | --- | --- |
| `reference` | string | `"Ioan 3:16"`, `"Psalmii 23:1-6"`, `"Ioan 3:36-4:2"`. For a passage, the whole range. |
| `translation` | string | Its abbreviation: `"VDC"`. |
| `book`, `bookCode` | string | `"Ioan"`, `"JHN"`. |
| `chapter` | integer | The chapter (a passage's first). |
| `verses` | array | `{ number, text }` of the verse on screen. Empty for Versete tineri, whose verses come as one text in `content.text`. |
| `secondary` | object or `null` | `{ translation, text }`: the second translation shown beside it. |
| `reader` | string or `null` | Versete tineri: who reads it. |

`media`:

| Field | Type | Meaning |
| --- | --- | --- |
| `type` | string | `scene`, `screen_share`, `video`, `image` or `deck_slide`. |
| `url` | string or `null` | A video's or image's address on the church PC. |
| `sceneName` | string or `null` | The OBS scene a `scene` item shows. |
| `slideIndex`, `slideCount` | integer or `null` | A presentation's (PowerPoint) slide, from 0, and its slides. |

### `screen`

| Field | Type | Meaning |
| --- | --- | --- |
| `isPresenting` | boolean | Presenting is on. |
| `isHidden` | boolean | The screens are blanked (Hide). |
| `obsScene` | string or `null` | OBS's current scene; `null` when OBS isn't connected. |

## Events

Church Hub compares the presentation before and after each change and sends, in this order: what left the screens, then what came on.

1. `screen.blanked` (the screens were hidden)
2. `<kind>.hidden` (what was shown left: another item, Hide, Stop)
3. `presentation.cleared` (presenting stopped, or nothing loaded any more)
4. `screen.unblanked` (the screens show again)
5. `<kind>.shown` (a new item is on the screens)
6. `song.slide_changed` or `bible.verse_changed` (the same item moved on)

So blanking sends `screen.blanked` then `song.hidden`, and unblanking `screen.unblanked` then `song.shown` again. Going from one song to the next sends `song.hidden` then `song.shown`. A change the screens don't show (moving on while blanked) sends nothing; unblanking then sends `shown` with where it is now.

| Event | When | `data` |
| --- | --- | --- |
| `stream.started` | The broadcast is live and OBS streams. | |
| `stream.stopped` | Stop was pressed (sent before the stream's session ends, so `stream` still describes it). | `error`: a message, when stopping met an error |
| `stream.failed` | Start failed at some step. `stream` is filled when the session had started, else off air. | `error`: the reason, a message |
| `song.shown` | A song comes on the screens. | |
| `song.slide_changed` | The song on screen moves to another slide, or its text changes. | |
| `song.hidden` | The song leaves the screens. | `previous`: the `content` that left |
| `bible.shown` | A verse, passage or Versete tineri entry comes on. | |
| `bible.verse_changed` | It moves to another verse or entry. | |
| `bible.hidden` | It leaves the screens. | `previous` |
| `announcement.shown` | An announcement comes on. | |
| `announcement.hidden` | It leaves. | `previous` |
| `media.shown` | A scene, screen share, video, image or PowerPoint slide comes on. Moving between a presentation's slides sends nothing. | |
| `media.hidden` | It leaves. | `previous` |
| `screen.blanked` | The screens are hidden. | |
| `screen.unblanked` | They show again. | |
| `presentation.cleared` | Presenting stops, or what was loaded is cleared. | `previous` |
| `obs.scene_changed` | OBS switches to another scene. | `scene`, and `previousScene` (`null` for the first one Church Hub sees) |

On `*.hidden` and `presentation.cleared`, `content` is the presentation after the change (often the next item, or nothing); `data.previous` is what left, in the same shape.

### `webhook.test`

Send test in Settings › Webhooks posts a `webhook.test` event: the same envelope, built from the stream and the screens at that moment, signed the same way. It goes only to that webhook (on or off), once, with no retries, and never into `events.jsonl`. Answer it with 2xx like any event. A webhook whose URL must be entered again (after a restore on another computer) sends nothing until it is.

## Examples

`song.shown`, during a stream:

```json
{
  "version": 1,
  "id": "evt_6b0f6c7e-2f4a-4d1e-9a51-3c2f7d1e8b90",
  "event": "song.shown",
  "occurredAt": "2026-12-13T10:14:02.418Z",
  "stream": {
    "isLive": true,
    "sessionId": "4f1c09b27ae35d8816c2a90be7d3f654",
    "folder": "2026-12-13_10-00_4f1c09b27ae35d8816c2a90be7d3f654",
    "source": "obs-relay",
    "title": "Serviciu de duminică dimineața",
    "youtubeUrl": "https://www.youtube.com/watch?v=AbCdEfGhIjK",
    "broadcastId": "AbCdEfGhIjK",
    "hlsUrl": "https://media.example.org/church-hub/2026-12-13_10-00_4f1c09b27ae35d8816c2a90be7d3f654/index.m3u8",
    "startedAt": "2026-12-13T10:00:05.112Z",
    "offsetMs": 837306
  },
  "content": {
    "type": "song",
    "kind": "song",
    "key": "song:412",
    "position": 0,
    "visible": true,
    "text": "Lăudați pe Domnul, toți cei ce-L iubiți,\nCântați-I cu bucurie",
    "song": {
      "id": 412,
      "title": "Lăudați pe Domnul",
      "number": "PDC 19",
      "musicalKey": "Re major",
      "slideIndex": 0,
      "slideCount": 6,
      "slideText": "Lăudați pe Domnul, toți cei ce-L iubiți,\nCântați-I cu bucurie"
    },
    "bible": null,
    "announcement": null,
    "media": null
  },
  "screen": { "isPresenting": true, "isHidden": false, "obsScene": "Cântare" }
}
```

`bible.verse_changed`, with no stream running:

```json
{
  "version": 1,
  "id": "evt_0c3d9a52-7e61-4b8f-8f0e-5d2a1c9e4b77",
  "event": "bible.verse_changed",
  "occurredAt": "2026-12-13T18:42:10.006Z",
  "stream": {
    "isLive": false,
    "sessionId": null,
    "folder": null,
    "source": null,
    "title": null,
    "youtubeUrl": null,
    "broadcastId": null,
    "hlsUrl": null,
    "startedAt": null,
    "offsetMs": null
  },
  "content": {
    "type": "bible",
    "kind": "bible",
    "key": "bible:1:43:3",
    "position": 15,
    "visible": true,
    "text": "Fiindcă atât de mult a iubit Dumnezeu lumea, că a dat pe singurul Lui Fiu, pentru ca oricine crede în El să nu piară, ci să aibă viața veșnică.",
    "song": null,
    "bible": {
      "reference": "Ioan 3:16",
      "translation": "VDC",
      "book": "Ioan",
      "bookCode": "JHN",
      "chapter": 3,
      "verses": [
        {
          "number": 16,
          "text": "Fiindcă atât de mult a iubit Dumnezeu lumea, că a dat pe singurul Lui Fiu, pentru ca oricine crede în El să nu piară, ci să aibă viața veșnică."
        }
      ],
      "secondary": null,
      "reader": null
    },
    "announcement": null,
    "media": null
  },
  "screen": { "isPresenting": true, "isHidden": false, "obsScene": null }
}
```

`stream.started`, with nothing on the screens yet:

```json
{
  "version": 1,
  "id": "evt_9a8e2f14-5c3b-4d6a-b7e1-02f4c8d9a3e5",
  "event": "stream.started",
  "occurredAt": "2026-12-13T10:00:09.874Z",
  "stream": {
    "isLive": true,
    "sessionId": "4f1c09b27ae35d8816c2a90be7d3f654",
    "folder": "2026-12-13_10-00_4f1c09b27ae35d8816c2a90be7d3f654",
    "source": "obs-relay",
    "title": "Serviciu de duminică dimineața",
    "youtubeUrl": "https://www.youtube.com/watch?v=AbCdEfGhIjK",
    "broadcastId": "AbCdEfGhIjK",
    "hlsUrl": "https://media.example.org/church-hub/2026-12-13_10-00_4f1c09b27ae35d8816c2a90be7d3f654/index.m3u8",
    "startedAt": "2026-12-13T10:00:05.112Z",
    "offsetMs": 4762
  },
  "content": {
    "type": null,
    "kind": null,
    "key": null,
    "position": null,
    "visible": false,
    "text": "",
    "song": null,
    "bible": null,
    "announcement": null,
    "media": null
  },
  "screen": { "isPresenting": false, "isHidden": false, "obsScene": "Început" }
}
```

## Versioning

`version` is the format's version, now `1`. Within a version, fields are only added, and new event names may appear: ignore what you don't know. A removal or a change of meaning raises the version. Check `version` and refuse (or log) one you weren't built for.

## The same events in the bucket

Each stream's folder in the S3 bucket holds `metadata/events.jsonl`: every live event of that stream, one `LiveEvent` per line, in order, the same objects webhooks receive (no `webhook.test`). A receiver that missed events can read them there after the stream.
