---
description: Line the livestream's cameras up with the console's audio in OBS - the automatic flash-and-beep test isn't in Church Hub yet; how to measure and set it by hand.
argument-hint: "[setup name, e.g. 'Main hall']"
---

# OBS camera sync

Follow Church Hub's mixing instructions: session, method, safety, values.

Setup: $ARGUMENTS

Church Hub talks to OBS for scenes (the Live Stream page), but it can't measure or set camera sync yet: the flash-and-beep test, applying the offsets and sync profiles come later. Say so plainly, then guide the person through it by hand.

## Why it drifts

Each camera reaches OBS late by its own amount (USB webcam ~100 ms, capture card 50–150 ms, NDI or a phone 150–400 ms); the console's audio over USB usually arrives sooner. So OBS delays the audio to the slowest camera, and the faster cameras to match it.

## Before

- Which audio input carries the console in OBS (X-USB, X-AIR, XR18, an ASIO driver)? Check it is the one used in the scenes that go live, and that the stream doesn't carry the console twice (two inputs), or the result can line up only one.
- Which sources are cameras: NDI and network feeds are often lyrics, slides or graphics; ask.
- Never while OBS is streaming (the test would show on the stream) or recording.

## Measure by hand

1. A sharp clap (or a clapperboard, or a phone flashing and beeping) right next to a mic that feeds the stream, in view of every camera.
2. Record a few seconds in OBS, then step through the recording frame by frame: the picture of the clap vs the spike in the audio. Each camera's lag = (frames between them) × the frame time (16.7 ms at 60 fps, 33.3 ms at 30 fps). Sound travels 2.9 ms per metre: keep the clap within a few cm of the mic.
3. Repeat 3–5 times per camera and take the middle value.

## Set it

- The console's audio input: OBS › Advanced Audio Properties › Sync Offset = the slowest camera's lag.
- Each faster camera: a Render Delay filter = the slowest lag minus its own.
- Check again: every camera within a frame (±17 ms at 60 fps, ±33 ms at 30 fps).

## Keep it

Write the result to the console memory (`device_memory_add_observation`): the cameras, their delays, the audio offset, and the date. It holds only while the same cameras, capture cards and settings are used: after any change, measure again.
