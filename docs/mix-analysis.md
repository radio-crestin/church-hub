# Mix analysis (CH-313)

How the mixing agents (Claude Code, Codex) measure the console's channels. They capture the audio without changing
anything on the console (or, at a tap point on an X32, changing the routing for the capture's seconds only), then
measure it per channel and between channels in Rust. This is the first part of Mix review: CH-325 adds proposals and
gating, CH-326 the Mix review mode, and CH-327 native listening (the simulated after, hearing, and the X32's output
taps).

## Tools

| Tool | Permission | What it does |
| --- | --- | --- |
| `audio_capture {channels?, main?, at?, seconds, audioDevice?}` | `mixing.control` | Takes the channels' audio and returns a `captureId`. The last 10 captures are kept. With `at` (X32), it takes the channels at that point of their processing. |
| `audio_analyze {captureId \| recordingId, tracks?, startS?, durationS?, pairs?, masking?}` | `mixing.view` | Measures a capture or a recording (the audio process's `acoustics.analyzeMix`). |
| `audio_spectrogram {captureId, track, fromS?, toS?}` | `mixing.view` | Draws one capture track as a spectrogram PNG (the recordings' spectrogram job). |
| `audio_simulate {captureId \| recordingId, track, proposalId \| changes, point?, startS?, seconds?}` | `mixing.view` | Renders one channel's track as a change would make it, into a capture of its own (CH-327, below). |
| `audio_hear {captureId, track, question, fromS?, seconds?}` | `mixing.control` | Has an audio model hear up to 30 s of one track, unless hearing was turned off (CH-327, CH-413, below). |
| `app_hearing_settings {allowed?, provider?, model?, openrouterApiKey?, openrouterBaseUrl?}` | `mixing.setup` | Reads or changes Settings › Mixing › Hearing; turning it on or choosing where clips go is an administrator's. |
| `app_hearing_codex` | `mixing.setup` | Whether this computer's Codex can listen, or what is missing. |
| `app_hearing_codex_sign_in` | `mixing.setup` | Starts Codex's "Sign in with ChatGPT" and returns its page; an administrator's, never an agent's. |

All of them are MCP tools and also `POST /api/mixing/tools/{name}`, both in the OpenAPI spec.

## Where the audio comes from

`mixAnalysis/captureAudio.ts` picks the source. Without `at`, `captureAsRouted.ts`:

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
- **X32:** card outputs carry input blocks, so they are `socket`; an output set on the card (P16, aux, XLR) carrying
  a channel's direct out is taken at its tap with `at`.

## Listening at a tap point (X32, CH-327)

`audio_capture {channels, at}` takes X32 channels 1-32 after their processing, several at once: `at` is `input` (the
output tap IN/LC, after the low cut), `pre-eq` (<-EQ), `post-eq` (EQ->), `pre-fader` (PRE) or `post-fader` (POST).
It is `mixAnalysis/taps/`:

- **The plan** (`planX32Taps.ts`): each channel gets an output whose source is its direct out (26 + channel - 1) and
  whose tap (`/outputs/{main,aux,p16}/NN/pos`) is `at`, on a card block carrying that output set
  (`hostfx/plan/x32SourcesToCard.ts`, shared with Monitor and Host FX). An output already carrying the channel comes
  first, then a free one; a stock X32 has every output patched, so failing that it borrows one (P16 16 down, then
  aux, then XLR). Each borrowed output, and each output whose tap moves under someone listening, is a `warning`.
  Host FX slots, monitors, the solo loop and other owners' pending restores are planned around; a clash refuses it.
- **Apply** (`applyTaps.ts`): it holds the console's routing as the owner `listening` (`claimRouting`), so a
  recording, the playback, a measurement or a ring-out refuses it and it them, then writes the plan as one
  change-log group, saving what it overwrote first in its restore point (`mixing_routing_restores`).
- **Capture, then put back** (`captureAtTaps.ts`): the USB sends are recorded for `seconds`, then the restore point is
  written back as one change-log group (`Put back: Capture of ...`), whatever happened in between. Each track's
  `point` is `at` and its `tap` the X32's token.
- **After a crash** the restore point stays in the database: Mixing › Recordings offers to put it back, and
  `usb_routing_restore` does. The next capture at a tap point takes it over and puts it back at its end.
- **Refused** while a recording runs on the console (a capture without `at` reads its files instead), on an X Air
  (each USB send has its own tap already), for the main mix, in a proposals-only session, and within the agent's 10 s
  pace (setting the taps is one change set).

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

## Hearing (CH-327, CH-413)

Measures say what the numbers are; `audio_hear {captureId, track, question, fromS?, seconds?}` says what a listener
would notice. It cuts one capture track to a 16-bit mono WAV of at most 30 s (the audio process's `acoustics.render`
with no operations) and has an audio model hear it with the agent's question.

- **On until someone turns it off**, in Settings › Mixing › Hearing (`app_hearing_settings`). Only an administrator can
  turn it on again or choose where clips go; anyone who may set up Mixing, agents included, can turn it off. While it is
  off, `audio_hear` is refused and nothing is sent. The page says in plain words that clips go to OpenAI.
- **Codex listens, with no key.** By default the clip goes to this computer's Codex, signed in with ChatGPT, whichever
  agent asks: `codex app-server` runs for that one question and ends with it (`hearing/codex/`). Its thread is kept
  nowhere and can only listen: no commands, files, web, apps or MCP servers (Church Hub's own included), and no API key
  from the environment. The clip is a `localAudio` part of its turn, so the model hears the sound itself, and the
  answer comes back in words. The model is the first in Codex's `model/list` that takes audio in (`gpt-6.3-astra` in
  0.180). Codex missing, signed out, signed in with a key, or too old: nothing is sent, the agent is told to measure,
  and the page shows the one button that fixes it.
- **Why Claude Code asks Codex:** Claude takes no sound in. Its Read tool refuses a .wav, and an MCP tool's
  `AudioContent` is saved to a file whose name is all the model gets (tried on 2.1.358, December 2026).
- **A service with a key** hears instead when an administrator chooses one: Gemini with Settings › Live translation's
  key, Gemini through OpenRouter with its own key (sealed in `mixing_hearing`, sent only to the address it was saved
  for; a new address drops it), or OpenAI with Live translation's key. OpenRouter and OpenAI get the clip as an
  `input_audio` part in Chat Completions; Gemini as inline data.
- **From v0.1.119:** a service saved without its key becomes Codex; one with its key stays, and off stays off.
- **The chat says so.** Before a clip leaves, the caller's chat shows how many seconds of which channel went where.
