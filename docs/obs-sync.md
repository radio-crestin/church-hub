# OBS camera sync: how it measures and sets the delays

How the camera sync test lines up each OBS camera with the console's audio, how accurate it is, and how to check it by hand. Open this file when you change `app/apps/server/src/service/mixing/obs/`, the page Settings › Livestream › Cameras, or need to explain a result. The steps for an agent are in the know-how command `obs-sync` (`service/mixing/know-how/commands/obs-sync.md`).

## One OBS connection

The sync uses the Live Stream's OBS connection and settings (`service/livestream/obs`: `obsConnection`, `getOBSConfig`). There is no second obs-websocket client and no second set of credentials. `obs_connect` saves host, port and password in Livestream's settings (the password sealed) and connects; `obs_status` reads through the same connection.

An OBS on this computer needs nothing typed (`service/livestream/obs/connectObs.ts`, the one way to connect, for the page, the mixer and `obs_connect`). OBS's WebSocket server is off until someone switches it on. Where the saved address doesn't answer, Church Hub reads the server's port and password from OBS's own settings (`this-computer/`: the plug-in's `config.json` from obs-websocket 5.5 on, before that a section of `global.ini`), and switches it on where it is off, always with a password. OBS reads that only as it starts, and an older one writes the file over as it closes, so OBS must be closed for it: the answer says what is missing (`close_obs`, `open_obs`, `wait`, `find_obs`), and asked again every two seconds it goes on by itself. Only a caller with `settings.edit` has OBS's settings changed. The client got two small additions for the sync: `ObsRequestError` carries obs-websocket's status code (604: the input has no audio), and `onEvent` lets the sync wait for `RecordStateChanged`.

While a test holds OBS (`isSyncTestRunning`), Livestream's callbacks leave its scene switch and recording alone: no mixing scene follow, no schedule automation, no scene broadcast. A test cut short by a restart is put back the next time OBS connects.

## What it measures

Each camera's picture reaches OBS later than its light hit the lens (sensor, encoder, USB or capture card, NDI), and the console's sound reaches OBS later than it hit the mic (converters, the console, USB). The test measures, for each camera, **picture delay − sound delay** as OBS sees them, with whatever sync offset and Render Delay OBS already has.

1. **Test scene.** `obs_sync_start` saves the program scene, puts every chosen camera side by side in a scene of its own (`Church Hub sync test`, a grid on the canvas), adds the console's audio input to it, mutes every other audio input and puts the scene on program (`obs/sync/prepareTestScene.ts`).
2. **Signal.** A screen shows a white flash with each of 8 beeps (1 kHz, 50 ms) after a 3 s countdown, at uneven gaps so a flash can't pair with the wrong beep even when a camera is more than a second late. The flash and the beep come **from the same device and clock**: Web Audio schedules the beeps, and each flash is drawn on the display frame that reaches the screen when its beep reaches the speaker (`AudioContext.getOutputTimestamp`). Two screens play it: the phone page Church Hub's own server serves at `/obs-sync/<token>/` (`obs/page/signalPageHtml.ts`, public, its test's random token is the key) and the app's **Flash on this screen** (client `features/mixing/obs/utils/syncSignal.ts`).
3. **Recording.** When the screen starts, OBS records the program (its own recording settings) until the last flash plus 2.5 s. Then OBS is put back: program scene, mutes, the test scene removed. The clip moves to `<data dir>/mixing/obs-sync/clips` (the last 5 are kept).
4. **Analysis** (`obs/sync/readSyncClip.ts`, Church Hub's bundled FFmpeg; no ffprobe ships with it, so frame times come from the `showinfo` filter and the audio's start from `ashowinfo`): each camera's tile is read as 16 × 9 brightness cells per frame; the cells that swing the most are the screen, wherever it is in the shot. A flash starts where they cross halfway between dark and lit (between two frames). In the program audio, a beep starts where its 1 kHz envelope crosses half of its direct level (before the room's echoes). The beeps and flashes are paired under the one shift that matches most of them; the camera's delay is the median of flash − beep, with the jitter (scaled MAD) and the number of pairs.
5. **Plan** (`obs/sync/planSync.ts`): the console audio's sync offset becomes as late as the slowest camera; each faster camera gets a Render Delay (a `gpu_delay` filter named `Church Hub sync delay`) for the difference. Delays already set are counted in; the user's own Render Delay filters are kept, so a camera with one can't get less than that and the sound waits for it. OBS's limits: sync offset −950 to 20 000 ms, Render Delay 0 to 500 ms (warned about when hit).

A camera's result is used when at least 5 of 8 flashes pair and the pairs agree within a frame; with 7 pairs and half a frame it is *high* confidence.

## Two ways in, both held

The console's sound can reach OBS two ways: Church Hub's mix ([broadcast-mix.md](broadcast-mix.md)) and straight from the console. Their delays differ, so where both are there the test has two rounds: 8 flashes with one heard, then 8 with the other (`obs/sync/splitRounds.ts`). A result gives each its own sync offset, and switching the sound later needs no new test. A way that wasn't heard in its round is said so in the result.

Between tests, `obs/hold/watchSounds.ts` looks every 20 s, and 2.5 s after OBS starts to read the mix, and keeps each measured sound where the test put it:

- **The mix.** Its delay is known at any time (the mix, its queue, how long ago OBS joined), so a restart of OBS or of Church Hub, another lookahead or another hold moves its offset by exactly the difference. The backup takes over inside the same feed, at the same delay, and the mix comes back in its place: each block carries its place on the card's stream, and one that comes after its turn is thrown away (`output/mix_queue.rs`).
- **Straight from the console.** OBS plays the card on the card's own clock, which runs a few millionths fast or slow: OBS lets the difference grow and then jumps. How far the card has run ahead since OBS opened the input says where it is (`cardSlip.ts`, `inputOpened.ts`), and the offset follows it in steps of 8 ms. From the first time that sound is lined up, the audio process listens to the card for its clock alone (`card.watch`, `watchCard.ts`), beside the mix when there is one; until then the mix's own feed counts it (`cardAheadMs`). The card's rate is known after 3 minutes and kept, for the times nobody counts. A clock can't jump: a step of more than 4 ms in 5 s is sound lost on the way to Church Hub, and isn't counted.
  OBS counts from when it opened the card, and jumps once a block of sound is 70 ms away from its count (`Audio timestamp … exceeded TS_SMOOTHING_THRESHOLD` with `--verbose`). Any block can come some milliseconds late, the first one too, so the jump comes sooner than the card's clock alone says: in OBS 32, 48 of 48 inputs jumped 2 to 13 ms before it, on two computers where the card's sound came 11 to 14 ms late at worst (earlier, some jumped up to 5 ms after it). Which one it will be can't be seen from outside, as one late block of OBS's own is enough. So from the moment it may happen (70 ms less how late the card's sound usually comes here, `cardLate.ts`) until it surely did, the offset stands half way. A card that runs 45 millionths off jumps every 26 minutes; for about seven minutes around each jump the sound is about a frame off, in the two-hour run 40 ms at most and more than a frame (33 ms) for about two of them. A computer that stalls makes it jump too: sound that comes more than about 70 ms after what OBS counts on is played that much later from then on. OBS doesn't say so, but the same stall shows in the card's sound here (`lateMs`), so Church Hub knows when it can't be sure where OBS counts from (`surePlace.ts`). Then it has OBS open the card again (`reopenInput.ts`: OBS closes the input, waits half a second and opens it, all by itself; an OBS that was closed in that half second gets the card back when it returns), and the count starts anew:
  - before each camera test, so what is measured is a sound whose place is known (not one made while streaming);
  - off air for a minute, once the computer has been calm for a minute, after a stall or when nobody watched the card since OBS opened it.

  A computer that stalls during a camera test leaves a result that is right only until OBS opens the card again: it is kept with the result (`unsure`), and with a profile saved from it, and the page asks for another test.

  While live OBS is left alone: the page says `stalled` until then. The mix carries its own times and doesn't move: with the card stalled for 120 and 250 ms, it stayed within 5 ms while the console's own input moved by more than 30.
- Never measured, but the other one is: its offset is worked out from the two delays (`estimateMix`, `estimateStraight`) and the page says it is an estimate. The guess in it is how much later the card's sound reaches Church Hub than OBS (`CARD_LATER_MS`): 11 to 29 ms in eight measurements with OBS 32, so 20 is within about 10 ms.

`obs_status`'s `soundSync` says whether the sound in use is matched, and when the test must be done again: never measured, the offset or a camera's delay changed in OBS by someone else, or a new camera. `stalled` needs no test: Church Hub puts the sound right itself once off air. An offset someone else set is left alone.

Two things OBS (libobs) does with a sync offset, both seen in OBS 32: it leaves out the first change from 0 while the input plays (`setAudioOffset.ts` sets 1 ms first), and it may leave the offset out when a Media Source's feed breaks off and comes back, until the offset changes (`retakeOffset.ts` moves it by 1 ms and back, 2.5 s after OBS reads the mix again).

OBS writes its scenes to disk when a scene, a source or their order changes, but not when a mute, an offset or a filter does: after a crash or a power cut those would be back as they were (seen in OBS 32). So a second after Church Hub changed one, it has OBS save: it puts a source of the scene shown where it already is (`savesScenes.ts`).

## Apply, undo, profiles

- `obs_sync_apply` sets the plan, refusing when those settings changed in OBS since the test (unless `force`). Every apply (a result, a profile, an undo) keeps what it replaced; `obs_sync_undo` puts that back, and undoing an undo redoes it. The OBS settings aren't console values, so they live in this undo of their own rather than the console's change log.
- Profiles (`mixing_obs_sync_profiles`) keep the audio offset and the cameras' Render Delay under a name, optionally for one OBS scene (a test of a scene saves for that scene). They are applied by hand (or by an agent), never on a scene change: moving the audio offset mid-stream makes the sound jump.
- The test's state is in memory and `<data dir>/mixing/obs-sync/state.json`, so a restart can put OBS back. Each step pings `mixing_changed` with `what: obs_sync`, sent only to Mixing pages on screen; the Cameras place reads `obs_status` again then, and never polls.

## Which inputs it measures

`obs/inventory/readInventory.ts` asks OBS, not a list of kinds, which inputs carry sound: every input gets `GetInputAudioSyncOffset` and `GetInputMute`, and obs-websocket answers 604 for one without audio, so a plugin's input (obs-asio's `asio_input_capture`) counts like OBS's own. It reads every scene's items with their eye (`sceneItemEnabled`), the groups in them and the scenes nested in them: an input is used in a scene when it and every group or scene around it is visible, and on program when that scene is on program; global audio (Settings → Audio) is always used. The console's input is one whose name or device says mixer (`looksLikeMixer`: X-USB, X-AIR, XR18, DN32, WING, Behringer, Midas), ranked on program, then visible in a scene, then hidden or in no scene; the test takes it alone only when it is the only one on the top rank. Otherwise `obs_sync_start` refuses with every candidate and the agent asks. Without `cameras`, the test measures the camera inputs visible in the scene given (or in some scene); a media source playing a local file is other video, not a camera, and an NDI or network feed (often lyrics or slides: `maybeOverlay`) is a camera only while visible in a scene.

## Why the beep doesn't come from the console

Nothing tells the flash screen when a beep played into a console channel leaves the computer: the output buffer moves it by tens of ms, more than a frame. So the beep comes from the device that flashes, and reaches the console the way a voice does: through a mic on stage (hold the speaker next to it) or, from this computer, through its sound output into the console.

## Accuracy

- A camera shows a flash up to a frame late. The flashes fall all over a frame (`syncPattern.ts`), so their median is within 6 ms of the truth at 24 to 60 frames a second, and their spread (the ± beside a result) is about a third of a frame even with a perfect camera. The e2e stand-in's clips hold it to a third of a frame (cameras 120, 100 and 210 ms late at 30 fps).
- Just before it records, the test has OBS put each sound where its offset says (`retakeOffset.ts`): a busy computer can leave it a block (21 ms) from there.
- What the test can't see: the flash screen's own display latency against its speaker (about a frame on phones; the page aims each flash at the frame that shows it), the speaker-to-mic distance (2.9 ms per metre: `micDistanceM`), and a TV or projector on the camera's way.
- Cameras that auto-expose may need a moment to settle; the countdown gives them 3 s.

## Checking it by hand

With real cameras, after applying:

1. In OBS, **Edit → Advanced Audio Properties** shows the console input's **Sync Offset**; each camera's **Filters** show the `Church Hub sync delay` Render Delay.
2. Run the test again: every camera should read within ±1 frame of 0 ms.
3. Clap in front of a camera, next to a vocal mic, while recording in OBS; step through the clip frame by frame: the hands meet on the frame where the clap starts, ±1 frame.

A real OBS with no camera: add a Browser Source showing the flash page's link with `?autostart` (its picture stands for a camera, its sound for the console's audio, with "Control audio via OBS" on), put a Render Delay of 150 ms on it, and measure it with `cameras` and `audioInput` both naming that source: it should read about +150 ms, and after applying, about 0.

## The OBS plugin

AI Mixing's OBS plugin is not ported. It was an audio source ("AI Mixing broadcast mix") that read AI Mixing's own audio engine's broadcast mix from Windows shared memory, aligned a backup source and compensated the engine's lookahead. Church Hub has no such engine here, and the camera sync needs nothing beyond OBS's own audio sync offset and Render Delay filter. Church Hub's own broadcast mix reaches OBS as one Media Source; whose sound OBS plays is one setting ([broadcast-mix.md](broadcast-mix.md), "Whose sound OBS plays").

## Tests

- `app/apps/client/e2e/mixing-obs-sync.api.spec.ts`: every tool against a stand-in OBS (`e2e/helpers/fake-obs-sync.ts`, obs-websocket v5) whose cameras are 120, 80 and 210 ms late and whose recordings are real FFmpeg clips: the measurement, apply, a second test at 0, undo, profiles per scene, cancel, refusing while live, the phone page, and permissions.
- `app/apps/client/e2e/mixing-obs-sync.spec.ts`: the Cameras place, Settings › Livestream › OBS's link to it, the in-app flash screen running a whole test, Apply and Undo, and a scene's saved settings (in Romanian).
- `app/apps/client/e2e/mixing-obs-sound-sync.api.spec.ts`: both ways in measured and held, through a restart of OBS, a changed mix and the card's clock; when the test is asked for again.
