# Mix analysis (CH-313)

How the mixing agents (Claude Code, Codex) measure the console's channels. They capture the audio without changing
anything on the console, then measure it per channel and between channels in Rust. This is the first part of Mix
review: CH-325 adds proposals and gating, CH-326 the Mix review mode, and CH-327 native listening (the simulated
after, hearing, and the X32's output taps).

## Tools

| Tool | Permission | What it does |
| --- | --- | --- |
| `audio_capture {channels?, main?, seconds, audioDevice?}` | `mixing.control` | Takes the channels' audio and returns a `captureId`. The last 10 captures are kept. |
| `audio_analyze {captureId \| recordingId, tracks?, startS?, durationS?, pairs?, masking?}` | `mixing.view` | Measures a capture or a recording (the audio process's `acoustics.analyzeMix`). |
| `audio_spectrogram {captureId, track, fromS?, toS?}` | `mixing.view` | Draws one capture track as a spectrogram PNG (the recordings' spectrogram job). |
| `audio_simulate {captureId \| recordingId, track, proposalId \| changes, point?, startS?, seconds?}` | `mixing.view` | Renders one channel's track as a change would make it, into a capture of its own (CH-327, below). |
| `audio_hear {captureId, track, question, fromS?, seconds?}` | `mixing.control` | Has an audio model hear up to 30 s of one track, only while an administrator allows it (CH-327, below). |
| `app_hearing_settings {allowed?, provider?, model?, codex?, openrouterApiKey?, openrouterBaseUrl?}` | `mixing.setup` | Reads or changes Settings › Mixing › Hearing; turning it on or choosing where clips go is an administrator's. |

All of them are MCP tools and also `POST /api/mixing/tools/{name}`, both in the OpenAPI spec.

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

## The simulated after (CH-327)

`audio_simulate` lets an agent hear or measure a change before it makes or proposes it. It changes nothing on any
console, so a proposals-only session may call it.

1. **The changes**: a proposal's (`proposalId`, one for the connected console) or the given ones, resolved as the
   console takes them (`simulate/simulationChanges.ts`). Host FX values are listed in `notSimulated`.
2. **The ops** (`simulate/simulateChanges.ts`): the channel's values now (`readTargetParams`, its preamp's gain
   among them) with the changes laid over them, through the chain in signal order (`simulate/channelChain.ts`):
   preamp gain, trim, low cut, gate, the compressor when its position is PRE, the EQ bands, the compressor after the
   EQ, the fader.
   - The track's `point` says how many stages it has already been through (`simulate/capturedStages.ts`). A
     recording made in Church Hub knows it from its saved routing (`recordingTrackPoint.ts`); an import doesn't, so
     the agent says it with `point`.
   - A stage the track hasn't been through yet is rendered whole, as it will be set.
   - A stage it has been through is rendered only when it changes, as the difference: a gain's change, a changed EQ
     band taken out (a bell or shelf of the opposite gain is the exact inverse) and the new one put in, a higher low
     cut added on top. A gate or compressor the audio already went through can't be taken back out: that change is
     listed in `notSimulated`, as are a lowered low cut there and an EQ cut band that changes.
   - The fader is always its change only, so the after keeps the capture's level.
   - Everything else (sends, pan, mute, inserts, effects, other strips, routing) is listed in `notSimulated` with
     its reason, never dropped. When nothing can be heard the call is refused.
3. **The render**: the audio process's `acoustics.render` (`church-hub-audio/src/modules/mix_render/`) reads the
   window as one channel, runs the ops on Host FX's filters and compressor plus a console-style gate, and writes a
   mono 32-bit float WAV into the new capture's folder. It runs on the acoustics workers, never on an audio callback.
4. **The capture**: `source: 'simulated'`, `simulatedFrom: {captureId | recordingId, track, proposalId?}`, one track
   labelled "… (simulated)", at most 30 s, kept with the other captures, so `audio_analyze` and `audio_spectrogram`
   work on it.

The e2e spec `mixing-audio-simulate.api.spec.ts` simulates a 320 Hz cut on the problem mix's vocal and checks that
the build-up is gone, that a send in the proposal is listed in `notSimulated`, and that the console is unchanged.

## ASIO

Every Windows build of the audio process has the ASIO host. The SDK is used under its GPLv3 licence; see
`audio-process.md`, under "Build and bundle".

## Hearing (CH-327)

Measures say what the numbers are; `audio_hear {captureId, track, question, fromS?, seconds?}` says what a listener
would notice. It cuts one capture track to a 16-bit mono WAV of at most 30 s (the audio process's `acoustics.render`
with no operations) and has an audio model hear it with the agent's question.

- **Off until an administrator turns it on**, in Settings › Mixing › Hearing (`app_hearing_settings`), because the
  audio leaves the computer. Only an administrator can turn it on or choose where clips go; anyone who may set up
  Mixing, agents included, can turn it off. While it is off, `audio_hear` is refused and nothing is sent.
- **Where clips go:** Gemini with Settings › Live translation's key, Gemini through OpenRouter with its own key (sealed
  in `mixing_hearing`, sent only to the address it was saved for; a new address drops it), or OpenAI with Live
  translation's key. OpenRouter and OpenAI get the clip as an `input_audio` part in Chat Completions; Gemini as inline
  data. The model is the provider's default unless one is set.
- **Codex hears natively.** While hearing is on with Codex's own hearing (the default), a new Codex conversation runs
  on `gpt-6.3-astra` (`-c model=…`), the only Codex model that takes audio in. Its `audio_hear` puts the clip into the
  turn running now (app-server `turn/steer` with a `localAudio` item), so the model hears it right after the tool
  result; nothing goes to the other providers. A terminal (PTY) session can't be given audio and keeps Codex's default.
- **The chat says so.** Before a clip leaves, the caller's chat shows how many seconds of which channel went where.
