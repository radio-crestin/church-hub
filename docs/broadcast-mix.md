# The broadcast mix: the livestream's own mix

The hall and the stream need different mixes: what sounds right in the room (the preacher's voice reinforced, the band
partly acoustic) sounds thin or unbalanced on a phone. The broadcast mix is a second mix, made on this computer from the
console's USB inputs, that only the stream hears. It never writes to the console, so the hall's mix stays the sound
engineer's. Open this when you work on any part of it: the mix itself, its tools, its output to OBS or the relay, or
its page.

## In short

- **Where it runs.** The audio process (`church-hub-audio`, [audio-process.md](audio-process.md), its `broadcast`
  module) taps the console's USB inputs on the same sound card a recording uses, and joins a running recording rather
  than opening the card again. A recording's routing and timing are never touched, and changing the mix never slows it.
- **What it is.** Channels (a USB input each, with trim, polarity, delay, fader, pan and up to 8 inserts), up to 8
  groups, up to 4 effects buses and a master. The master always ends with a −1 dBTP true-peak limiter, and its
  loudness is measured (EBU R128) against a target (−16 LUFS by default). It runs in 10 ms blocks on a thread of its
  own. The inserts are Church Hub's Host FX effects ([CH-295](../app/apps/server/src/service/mixing/README.md#host-fx-hostfx-ch-295)).
- **Several sound cards.** Channels may take inputs from other cards of this computer too (a USB microphone, line in):
  [Several sound cards](#several-sound-cards).
- **Following the console.** A channel set to *follow the console* is on the air only while the console has it open:
  its on switch, its DCAs and mute groups. Church Hub reads the routing once, then follows the console's own events, so
  there is no polling timer. *Always on* and *always off* ignore the console.
- **Profiles.** Named sets of channels on or off and insert values ("Sermon", "Worship"). They are chosen by the OBS
  scene, by what the mix hears (speech, a song, a prayer), or by hand. The detection hears the inputs as the mix does,
  on a thread of its own, and compares each microphone with its own quiet level. A channel that is *always off* stays
  off in every profile the scene or the detection chooses. Chosen by hand, a profile switches on the inputs of this
  computer that it has on air (they have only On and Off), in the same undo step.
- **Output.** The mix leaves by one feed on `127.0.0.1`. The backup, made from one or two USB inputs so it doesn't
  depend on the mix, takes its place in the same feed, at the same time, when a block of the mix is late: the mix
  waits 40 to 50 ms for its blocks, and 10 ms more each time a minute has ten late ones, up to 100 ms. With no backup
  inputs only the late blocks are missed, and the mix goes on as soon as it is there again. Either:
  - **OBS** (`target: obs`): Church Hub creates a Media Source over obs-websocket, "Church Hub · Broadcast mix", in
    every scene. Nothing is installed in OBS. Which other sounds it mutes: "Whose sound OBS plays" below. The feed is
    endless WAV (32-bit float, 48 kHz) over HTTP, `http://127.0.0.1:<port>/mix.wav`, made to be **always the same time
    behind** (`output/wav/` in the audio process), so a sync offset set once stays right:
    - a caller first gets the last 200 ms at once, so whenever OBS joins it plays that far behind;
    - the sound is held to the computer's clock, which OBS plays on: the card's clock is measured against it
      (`cardPpm`) and the sound made a few millionths longer or shorter;
    - `firstSoundAtMs` says when the first sound OBS got reached the feed, so its whole delay can be worked out.
  - **The relay** (`target: relay`): Church Hub's stream engine (the OBS relay or the camera stream) takes the mix
    feed as its sound in place of the source's own. It restarts only when the feed comes or goes. If the feed is down
    when the stream starts, it starts with the source's own sound and says so in the events.
- **Monitoring.** `monitor.start {source: "broadcast"}` (the listeners' mix `broadcast`) plays the mix's monitor point on a phone or a computer
  ([monitor-audio.md](monitor-audio.md)); solo (PFL or AFL) changes only what the monitor hears. With `node` it plays
  one part alone, for each listener their own: a group or an effects bus as it goes into the master, or a channel after
  its inserts, before its fader and mute, so a microphone can be checked while it is off the air. A listener follows
  the part by its name when the setup changes (`Graph::take_over`), and stops when it is gone.
- **Offline.** A multitrack recording can be played into the live mix in place of some channels (`broadcast_play`), or
  rendered through the mix faster than real time (`broadcast_render`). A render reports the loudness per part, the
  speech-to-pause ratio, the tone, every insert's meters and the detection's decisions.

## Several sound cards

Every sound card runs on a clock of its own: two that both say 48 kHz drift apart by up to a few hundred millionths,
which is a dropped or repeated piece of sound every few seconds if nothing is done.

- **The mix's own card** (card 0, the console's) paces the mix, exactly as when it is the only one. If it goes, the mix
  stops and starts again on the first card that is there; the one that went is then tried every few seconds as one of the
  others and joins again. Another card never plays in its place, not even one of the same name: that is a second
  microphone, which nobody put in the mix. Only a console's is found by its name too, when another socket gave it another
  id; any other is then chosen again. Linux's sound server would move the recording to another microphone by itself: the
  stream ends instead (`audio-io/src/source_watch.rs`). The console's state, the backup's inputs and a recording played or rendered through
  the mix are about this card's inputs only: a channel on another card that follows the console is always open, plays on
  live during a playback, and is silent in a render.
- **The others** (up to 7) are brought to its clock (`audio_io::ClockedTap`). Both cards' callbacks note when their
  blocks came, and a line through those times (`clock.rs`) says which of a card's frames came with which of the mix's;
  a windowed-sinc resampler (`resampler.rs`) reads there, so 44.1 and 16 kHz cards fit in as well. The stretch follows
  the clocks, not how full a buffer is, so the pitch doesn't waver.
- **Their delay.** A card's sound waits for its longest block, plus 4 ms or more by how uneven its blocks come, and
  5 ms more each time one still comes too late (at most 60, until the card opens again). Its channels are that much
  behind the console's, 10-25 ms as a rule (`latencyMs` in the status says how much); a channel's own delay lines the
  others up where it matters, as when two microphones hear the same voice.
- **One that is late, unplugged or taken** never holds up the mix: its channels fade out in 5 ms and it is tried again
  every 3 s, then fades back in. Each change is in the mix's events and `broadcast.state {cards}`.
- **What plays on the master card meanwhile** (a recording back through the console, a speaker's sweep, Host FX) has a
  stream of its own beside the mix's, which takes only the inputs: neither its start nor its end is heard in the mix. On
  an ASIO card the driver restarts for it, a short pause in the mix, so play back and measure before or after a service.
- **ASIO.** Its drivers run one card at a time, so an ASIO card can't join a mix that runs on another ASIO card: it is
  shown as lost with that reason.
- **Changing cards** (or anything else that needs a new graph) keeps the others playing: the new graph hears the last
  blocks first, so its delays and lookaheads are already full, then both mix one block and the sound goes over from the
  old one to the new (`run/next.rs`).

In the code: `cards/` opens and watches them, `layout.rs` says which columns of a mixed block are whose inputs, and
`run/inputs.rs` puts the block together on the mix thread. To try it with no hardware, use the test cards
([audio-process.md](audio-process.md#modules)).

## Virtual mixers

The mix lives on a **virtual mixer** (`mixers/virtual/`). One is there from the start (id `virtual`, next to Host FX),
asleep: nothing runs until it is switched on. More can be made, each with its own name, channels, output and saved
configurations; all are saved, **one plays at a time**.

- **Where they are kept.** The list and which one plays: app setting `mixing_virtual_mixers`. Each one's setup:
  `mixing_broadcast` for the one from the start, `mixing_broadcast:<id>` for the others.
- **Which one a call means.** Every `broadcast_*` tool and route takes `mixer`; without it, the one that plays.
- **Taking over.** Switching another one on switches the one that plays off, and carries its output over when the next
  one goes nowhere by itself, so OBS and the stream go on with the new mix. Both are one change set. One that can't
  start leaves the earlier one playing (`playInstead`).
- **Making one** is one function, `createVirtualMixer`, behind one tool, `mixer_create`, which the button calls too
  (`POST /api/mixing/tools/mixer_create`): a name and the inputs, of the console or of this computer's own cards (`mixer_inputs` lists them).
  Without a console it runs on the first card it uses.
- **In the app** one is made from the Add window (Settings › Mixing › Devices, and Add mixer in Mixer's selector) or
  with New virtual mixer; Devices lists them beside the consoles, each with a page for its name and removing it.

## The change log

Every write is logged in Changes with the value it replaced (target `{kind: 'broadcast', node, name?, insert?}`, or
`{kind: 'mixer', mixer, id}` for a mixer made, renamed, removed or switched, and for a configuration saved, renamed or
deleted), so Undo and "Back to here" work as they do for the console. A configuration saves the mix's whole setup
(section `broadcast`), but not its output, which stays this computer's.

While the mix is **on air** (a service is live, or the mix runs with an output), the assistant's and automation's
writes are guarded:

- **Structural changes are refused** (409, "On air: the operator applies this"): a new setup, inserts added or
  removed, the output, switching the mix off, putting the backup on air, removing a profile. Switching on a mix that
  goes to OBS or the stream is refused too, whichever mixer's: it would take the place of what the service is heard by.
- **Skipped, with a reason:**
  - `protected`: the master pulled down, or a speech channel pulled down or set always off;
  - `step_too_large`: a level step over 10 dB;
  - `rate_limited`: writing too often.

The setup is checked by the audio process's own rules (`broadcast.validate` when the mix is stopped, `broadcast.apply`
when it runs), so the server keeps no copy of them. A setup it refuses comes back as a 400 with its reason, and
nothing is saved.

## AI Mixing's setup, copied once

AI Mixing's virtual mixer is the one this mix was ported from, so its setup comes over with its values as they are
(CH-381). `broadcast/aiMixing/bringAiMixing.ts` copies it by itself, once, the first time a console connects on the
computer AI Mixing is set up on. While the mix is still empty there, its page offers the copy as a button (CH-423).

- **Where it reads.** `broadcast.json` (the mix) and `audio-engine.json` (the sound card), in `io.bringes.ai-mixing`
  under the computer's app settings folder (`%APPDATA%`, `~/Library/Application Support`, `~/.config`); the one saved
  last, when AI Mixing also ran from its source. The files are only read.
- **When.** As a console connects (the practice mixer has a card of its own, so it doesn't count). Not while a service
  is live, nor when this mix has an output already; then the next connect tries again. Once it came over (app setting
  `mixing_ai_mixing`: `at`, `groupId`, `left`), it never does again by itself, also after an Undo: what changes in AI
  Mixing later stays there. Why it didn't come is in the log.
- **By hand.** `broadcast_ai_mixing` says whether it is offered (the mix is empty, and AI Mixing's setup or its source in
  OBS is there), what was copied, and why it can't be now: no console, the practice mixer, not connected, no setup
  found, none of its channels, a file that can't be read, a live service, or a mix that goes out already
  (`whyNotCopy.ts`, said as `plan.aiMixing.cannot.*`). `broadcast_ai_mixing_copy` (`mixing.setup`) copies it, never over
  a mix that has channels.
- **What comes.** Channels with their USB inputs, groups, effects buses and master, every effect with its preset and
  values, the loudness target, listening, profiles, rules, the backup's inputs; and the card settings the mix runs on:
  the console's sound card with its rate, and the buffer it shares with Host FX.
- **What doesn't**, each said in `left`, on the mix's page until OBS plays the mix: installed plug-ins (the mix runs only built-in
  effects), an effect, preset or parameter Church Hub doesn't have, a bus's key, a card this computer doesn't have,
  Host FX's chains on the console.
- **How it is written.** One change group, "Copied from AI Mixing" (`import:ai-mixing`): the whole setup (`config`), the
  console's card (`card/<console id>`) and `bufferFrames`, in place of what is there. One Undo puts all three back. The
  mix stays off and goes nowhere, so OBS and the stream sound as before.
- **The sound.** The same. Six tracks (voice, vocal, guitar, kick, overhead, pad) went through both mixers offline: a plain
  mix, a full one (groups, sends, two effects buses, master, 13 effects), and each effect alone, once with a preset and
  once with its values changed. Up to 20 kHz the difference stays at least 70 dB below the mix (73.7 dB for the full
  one; the limit was 60). Not covered: the voice isolator, whose model wasn't there (both let the sound through). Three things to know when you measure it again: Church Hub's last limiter rounds off what
  is above 20 kHz; it runs each effect for one silent block first, so an effect that moves by itself (a reverb, a
  chorus) is 10 ms ahead unless AI Mixing's recording starts 10 ms later; and the loudness leveler takes about 4 s to
  settle on the same gain. AI Mixing never lets an effect on a group, an effects bus or the master hear another group
  (only a channel's), so there the copy leaves the key out and says so.

## Whose sound OBS plays

*Settings › Livestream › OBS › Sound in OBS* is one choice of two:

- **Church Hub's virtual mixer** (`church-hub`): this mix, with its own backup in the same feed. The page means the one
  that plays; a mixer's own desk has the same step for any of them (**Use in OBS**, `obs_sound_set` with `mixer`), and
  says which one OBS plays.
- **Straight from the mixer** (`mixer`): OBS takes the console's USB input itself.

A mixer that OBS plays isn't heard on the computer Church Hub runs on while OBS records that computer's sound
(`obs_sound`'s `computerSound`, OBS's "Desktop Audio"): OBS would hear it twice. A phone or another computer can.

Neither is chosen while OBS plays a sound of its own. One of those is AI Mixing's source, the older separate program's:
it is no choice (CH-423) and the page doesn't name it, only that OBS has its own sound (`playsOwn`). It plays on, also
after an update, until someone chooses. Up to v0.1.119 it was one, `ai-mixing`: `savedSource` reads that as null.

An empty mix can't be chosen, also not to wait for a service's end. With channels, **Listen** plays the mix on this
device before OBS gets it (`useHearMix`): a mix that is off is switched on with no output, and off again after.
One that is off with its output still on OBS or the relay isn't started (`toHear`): its sound would go there at once.

Code: `service/mixing/obs/sound/`; tools `obs_sound`, `obs_sound_set` and `obs_sound_put_back`.

- **Who gets it by itself.** A new OBS (nothing in any scene, no console input, no AI Mixing) gets Church Hub's sound
  once it connects and the mix has channels (`firstObsSound`). One already in use keeps its sound until someone
  chooses; the page's dialog first says what is added, muted and hidden (`obs_sound`'s `own`).
- `applyObsSound(source, writer, mixerId)` is the one place that switches. A mixer that takes over from another in OBS
  uses the same Media Source. The new sound starts and OBS plays it, then the others stop:
  never both, never none. One that can't start (no console, no channels, no console input on OBS's computer, nothing
  heard from it in 5 s, OBS doesn't read the mix within 15 s) is taken back, and the refusal says why.
- **During a service** nothing switches: a choice waits (`waiting`) and is made a minute after OBS stops streaming and
  recording (`applyWaiting`; the mixer chosen is `waitingMixer`, and one removed by then is forgotten), so a stream cut off and started again counts as one service. With the console switched off
  by then it waits on until the console is back, and one that fails is tried again at the next looks (six in all, 20 s
  apart). `obs_sound_set` with `source: null` (the page's "Don't change it") forgets it, also for an OBS that keeps its
  own sound. Nothing switches while a camera test runs, and none starts meanwhile.
- **To Church Hub:** the mix is enabled with `output.target: obs`; once OBS reads its feed, every live capture that can
  carry the service (the console's input, microphones, a camera's own sound) is **muted**, and AI Mixing's source (kind
  `ai_mixing_broadcast`) and its backup are **hidden** in every scene and group: its plug-in unmutes itself. Desktop
  sound, media files, browsers and NDI are left alone.
- **To the mixer:** the console input OBS played before is unmuted. An OBS without one, or with another in each scene
  (none is heard in all of them), gets *Church Hub · Mixer*: a copy of the one it played, or a capture of the device
  that looks like the console, on the backup's two channels.
  OBS's own level meters must show it before the mix leaves.
- **Put OBS back:** the first switch remembers the mutes, sync offsets, camera delays and hidden items as they were, and
  each later one those of what OBS got since (`rememberBefore`); `putObsBack` sets them again and removes what Church
  Hub added. A virtual mixer that already played outside OBS plays on; one started for OBS stops, and no other
  stays set to go to OBS (`takeMixOut`). AI Mixing's source is shown again exactly where it was hidden, before the mix
  leaves. An OBS that played the mix before anyone chose gets the mix back. Refused while live.
- The mix reaching or leaving OBS any other way (its *Output*, Undo, Redo, switched off) does the same:
  `mixFeedHeard()` remembers how OBS was, then mutes and hides the others, also in an OBS nobody set here before;
  `mixLeavesObs()` brings them back first. An OBS that played the mix already as Church Hub started is left alone.
- OBS lists an input for about 0.1 s after it answered that it is removed: what Church Hub asks about a listed input
  goes through `ifInObs()` (or `readAudioState`), which reads "not in OBS" as gone, never as a failure.
- Another sound for OBS is one more route in `obs/sound/routes/` (`start` resolves once OBS plays it, `stop`).
- Its delay against the cameras: [obs-sync.md](obs-sync.md), "Two ways in, both held".

## Tools

The 33 `broadcast_*` tools (`tools/broadcast/`, listed at `GET /api/mixing/agents/tools`, each with a REST twin at
`POST /api/mixing/tools/{name}`):

- **The mix:**
  - `broadcast_status`, `broadcast_get`, `broadcast_apply`, `broadcast_enable`;
  - `broadcast_channel_set`, `broadcast_bus_set`;
  - `broadcast_channel_add`, `broadcast_channel_rename`, `broadcast_channel_remove`;
  - `broadcast_effects`, `broadcast_insert_add`, `broadcast_insert_set`, `broadcast_insert_remove`,
    `broadcast_insert_params`.
- **Profiles and the air:**
  - `broadcast_profiles`, `broadcast_profile_set`, `broadcast_profile_save`, `broadcast_rules_set`;
  - `broadcast_on_air`, `broadcast_output` (changing it needs `mixing.setup`), `broadcast_solo`.
- **Measuring:**
  - `broadcast_events`, `broadcast_diagnose`, `broadcast_reset_loudness`, `broadcast_record`.
- **History:**
  - `broadcast_versions`, `broadcast_restore`, `broadcast_ai_mixing`, `broadcast_ai_mixing_copy`.
- **Recordings:**
  - `broadcast_play`, `broadcast_play_stop`, `broadcast_render`, `broadcast_render_status`.

## Where the code is

- `app/tauri/crates/church-hub-audio/src/modules/broadcast/`: the mix, the detection, the output and the render.
- `app/apps/server/src/service/mixing/broadcast/`:
  - `engine/` (start, stop, apply, recovery after the card or the process goes);
  - `follow/` (the console and the OBS scene);
  - `aiMixing/` (the one copy: `files/` reads, `convert/` makes them this mix's, `copyAiMixing.ts` copies,
    `bringAiMixing.ts` says when by itself);
  - `changes/` (the change log, the guards, undo, restore);
  - `output/` (feed ports, OBS inputs and failover, the relay's arguments);
  - `meters/`, `render/`, `store/` (app setting `mixing_broadcast`).
- e2e: `mixing-broadcast.api.spec.ts` (the setup, follow, undo, inserts, profiles, versions, a viewer) and
  `mixing-broadcast-output.api.spec.ts` (OBS's Media Sources, failover, the on-air guards),
  `mixing-ai-mixing.api.spec.ts`, `mixing-obs-sound.spec.ts` and `mixing-obs-sound-choice.api.spec.ts` (AI Mixing's
  setup, whose sound OBS plays). Three test-server-only hooks help them, under `POST /api/mixing/test/`:
  `broadcast-write`, `broadcast-feed-drop` and `obs-sound-look` (a look at OBS's sound as if a minute had passed).
