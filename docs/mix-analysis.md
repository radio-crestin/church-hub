# Mix analysis (CH-313)

How the mixing agents (Claude Code, Codex) measure the console's channels. They capture the audio without changing
anything on the console, then measure it per channel and between channels in Rust. This is the first part of Mix
review: CH-325 adds proposals and gating, CH-326 the Mix review mode, and CH-327 native listening.

## Tools

| Tool | Permission | What it does |
| --- | --- | --- |
| `audio_capture {channels?, main?, seconds, audioDevice?}` | `mixing.control` | Takes the channels' audio and returns a `captureId`. The last 10 captures are kept. |
| `audio_analyze {captureId \| recordingId, tracks?, startS?, durationS?, pairs?, masking?}` | `mixing.view` | Measures a capture or a recording (the audio process's `acoustics.analyzeMix`). |
| `audio_spectrogram {captureId, track, fromS?, toS?}` | `mixing.view` | Draws one capture track as a spectrogram PNG (the recordings' spectrogram job). |

All three are MCP tools and also `POST /api/mixing/tools/{name}`, both in the OpenAPI spec.

## Where the audio comes from

`mixAnalysis/captureAudio.ts` picks the source.

- **While a recording runs on the console**, the capture is a window of the recording's own files: the last `seconds`,
  waiting for the rest if the recording is younger than that. Nothing else is captured. The recording's routing, USB
  channels and sound card are left alone (the live-service rule).
- **Otherwise**, the capture records the USB sends as routed now. The audio process runs `record.start` into
  `<data>/mixing/captures/<id>/`, one 24-bit WAV per send (the console's own resolution), for `seconds` (at most
  120), then `record.stop`.
  - It joins the sound card's stream at the rate a recording would use, so a recording that starts meanwhile is
    neither refused nor slowed.
  - It claims no routing, so it never holds up a recording or a playback.
  - Only one capture runs at a time.
- It never writes routing. A channel that isn't on a USB send is listed in `missing`. Changing the routing is the
  operator's, through `usb_routing_set` or a recording's plan; in CH-325 the agent will propose it instead.

Each track says where on the channel its send takes the signal (`point`, `mixAnalysis/usbSends.ts`):

- **X Air:** `socket` (AIN), `input` (IN, before any processing), `pre-eq`, `post-eq`, `pre-fader` (PRE, after the
  channel's processing) or `post-fader`. Main L/R and the buses are `mix`.
- **X32:** card outputs carry input blocks, so they are `socket`. Its output taps are a follow-up (CH-327).

A channel sent at two points is measured pre against post on its own (`prepostPairs.ts`). Each tool call is the whole
lifecycle: no timer, poll or stream runs before or after it (CH-259).

## The measures

The measures are in `room_acoustics::mix` (`app/tauri/crates/room-acoustics/src/mix/`). They are pure Rust; the
loudness uses the `ebur128` crate. The audio process reads the WAVs with audio-io's reader, so RF64 files and a
recording still being written both work.

- **Per track:**
  - levels: peak, true peak, RMS, crest, and the level while the track plays;
  - loudness: integrated LUFS, the loudest short-term (3 s) moment, and the loudness range;
  - noise and activity: the noise floor (the quietest tenth), the share of time it plays, clipping runs, and a gate's
    work (the share of time at digital silence, and how often it opens);
  - spectrum: third-octave bands while it plays;
  - **ringing**: narrow peaks over the octave-smoothed spectrum, with Hz, dB and Q. `feedbackRisk` is set at Q 15 or
    more and 10 dB or more;
  - **build-ups**: third-octave bands 5 dB or more over the median of the bands two octaves either side. The window is
    symmetric, so a tilted spectrum cancels out.
- **Between tracks:**
  - **masking**: the bands where two tracks play at once within 6 dB of each other, 20 dB over their noise;
  - **`delay`** (asked pairs): GCC-PHAT time, polarity and confidence, over the loudest 5 s;
  - **`prepost`** (asked or automatic): gain (the median over the moments), the EQ curve (each band's change less the
    median band's), crest change, compression slope and ratio, and the share of moments gated.

The e2e spec `mixing-audio-analysis.api.spec.ts` checks every measure against a known-problem multitrack
(`e2e/helpers/problem-mix.ts`):

- a ringing 2.5 kHz resonance;
- a 320 Hz build-up;
- a 2:1 compressed and gated post with a 320 Hz cut;
- a second mic 2 ms late and inverted;
- keys masking the vocal.

It also covers a practice-mixer capture and a capture during a running recording.

## ASIO

Every Windows build of the audio process has the ASIO host. The SDK is used under its GPLv3 licence; see
`audio-process.md`, under "Build and bundle".
