---
description: Line every OBS camera up with the console's audio for the livestream - measure each camera's delay with a flash-and-beep test and set the audio sync offset and Render Delays in OBS, per scene. Load when the stream's picture and sound are out of sync, after changing a camera, capture card, NDI feed or the console's USB, or before a livestream.
argument-hint: "[scene or setup name, e.g. 'Main hall']"
---

# OBS camera sync

Follow Church Hub's mixing instructions: session, method, safety, values.

Setup: $ARGUMENTS

Each camera reaches OBS late by its own amount (USB webcam ~100 ms, capture card 50–150 ms, NDI or a phone 150–400 ms); the console's audio over USB usually arrives sooner. The test measures each camera against the console's audio as OBS records them; then OBS delays the audio to the slowest camera, and each faster camera gets a Render Delay to match it. The person sees the same thing in Settings › Livestream › Cameras.

## 1. OBS

1. `obs_status`. Church Hub reaches OBS through the Live Stream's one connection (Settings › Livestream › OBS): never ask for a second one.
2. Not connected: `obs_connect` with no arguments. An OBS on this computer needs nothing typed: Church Hub switches its connection on by itself, and the error says what the person does (close OBS, then open it); do that and call it again. Only for an OBS on another computer, ask the person to enable **Tools → WebSocket Server Settings → Enable WebSocket server** there (port 4455; **Show Connect Info** has the password), then `obs_connect` with host, port and password (it saves them in Livestream's settings; needs `settings.edit`). Never repeat the password back.
3. `soundSync` says whether the sound OBS plays is lined up; `again` why it must be measured (again). Between tests Church Hub keeps it lined up by itself. `obs_sound` says whose sound OBS plays (Church Hub's mix or straight from the console); `obs_sound_set` changes it, only when the person asks.
4. OBS must run on this computer: the test clip is read from where OBS saves it.

## 2. Check the sources

From `obs_status`, read where each input is used: `usedInScenes` (visible there), `hiddenInScenes`, `onProgram` (the stream carries it now), `global` (Settings → Audio, always mixed). An input hidden in every scene is not what the stream carries, whatever its name.
- **Console audio**: among the inputs with `looksLikeMixer` (X-USB, X-AIR, XR18, an ASIO driver of the console), `mixerCandidate: "default"` is the one the test takes without `audioInput`. When there is none, or `obs_sync_start` refuses with a list, ask the person which input the stream uses (2–4 options, the one on program first), then pass it as `audioInput`. A `warnings` entry saying the stream carries the console twice: tell the person; the test lines up only one.
- **Cameras**: without `cameras`, the test measures the cameras visible in the `scene` given, else in some scene (`leftOutCameras` says which were left out and why). Media files are under `otherVideo`. NDI and network feeds (`maybeOverlay: true`) are often lyrics, slides or graphics: ask before measuring them.
- OBS **streaming**: stop. The test puts all cameras side by side on program and viewers would see it. Only with the person's clear yes, `allowWhileStreaming: true`. OBS **recording**: ask them to stop it first.

## 3. Run the test

1. `obs_sync_start` (with `scene` to measure one scene's cameras, or `cameras`, `audioInput`). OBS now shows the test scene; the other audio inputs are muted. Church Hub's scene follow and automation leave it alone.
2. Tell the person how to give the signal, and wait until they are ready:
   - **A phone** (best): open `page.network[0]` on a phone on the same network, volume up (iPhone: ringer on), hold it where every camera sees it, **right next to a mic that feeds the stream**, tap Start.
   - **This computer**: Settings › Livestream › Cameras → **Flash on this screen**, its speaker next to a mic, or its sound output going into the console.
   - A mic more than a few cm from the speaker: pass `micDistanceM` (2.9 ms per metre).
3. `obs_sync_status` with `waitSeconds: 60` until `measured` or `failed` (3 s countdown, 8 flashes and beeps, then the measuring: about 15 s; 16 flashes, about 30 s, when both Church Hub's mix and the console's own input are in OBS, so each gets its offset). A test nobody starts is cancelled after 5 minutes; `obs_sync_cancel` stops one and puts OBS back.

## 4. Read the result

- Per camera: picture after sound in ms, flashes paired (x/8), jitter, confidence (`summary` has one line each). A camera with a `problem` is left out of the plan: say why and offer to test it again (screen bigger or closer to that camera).
- `failed` with no beeps: the beep didn't reach OBS on the console's audio input. Check the mic is unmuted and in the mix that feeds the USB, the phone's volume, and `audioInput`.
- The plan: the audio's sync offset and each camera's Render Delay, before → after. Show it as a short table.

## 5. Apply and check

1. With the person's yes, `obs_sync_apply`; `saveAs` with the scene's or setup's name ($ARGUMENTS) keeps it as a profile (for the scene the test measured). It refuses when someone changed those settings in OBS after the test: measure again, or `force: true` if they want this result anyway.
2. Test once more: every camera within a frame (±17 ms at 60 fps, ±33 ms at 30 fps).
3. `obs_sync_undo` puts back the settings the last apply replaced (a test's result or a profile); undoing an undo redoes it.
4. Write the result to the console memory (`device_memory_add_observation`): the cameras, their delays, the profile name and the date.

## Profiles

`obs_sync_profile_list`, `obs_sync_profile_save` (what OBS has now; with `scene`, that scene's cameras), `obs_sync_profile_apply` (after OBS was reset, or before a scene with other cameras goes live), `obs_sync_profile_delete`. Profiles are never applied by themselves when the scene changes: moving the audio offset mid-stream makes the sound jump. A profile is right only while the same cameras, capture cards and settings are used: after any change, measure again.
