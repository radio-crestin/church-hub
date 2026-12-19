---
description: Monitor wedge and in-ear mixes and FX sends on X32/X Air - tap points, per-musician starting mixes, stereo in-ears, monitor safety. Use when a musician asks for more or less of something, when setting up monitors, or routing to effects.
argument-hint: "[who and what, e.g. 'drummer wants more bass' or 'set up in-ears for the worship leader']"
---

# Sends: monitors and FX

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

A monitor mix is the musician's mix, not yours: give them what they need to play in time and in tune, as little as possible of everything else. Less in the wedges means a cleaner sound in the hall and less feedback.

## Before you start

- **Memory:** read `device_memory_get` (this console), `agent_memory_get` (how this church wants it mixed) and `room_memory_get` (the hall, its mics, who plays) before any change, and follow them; the person's edits win. Before you finish, one row per new finding: `device_memory_add_observation`, `agent_memory_add_observation` or `room_memory_add_observation`.
- **Vocals:** before changing a singer's monitor, `vocal_blend_context` (who sings, their monitor wishes, the sound notes about them): what the person wrote wins. Write each change and its reason with `sound_note_add` (kind "changed").
- **Show, then apply:** `map_highlight` the controls and the values you are about to set, so the person sees them in the app; `map_status` says whether they applied or dismissed it (never apply what they dismissed); `map_clear` when done.
- **Why:** the reasons behind monitor mixes are in `mixing-reference`.

## Where sends go

- X32: `/ch/01/mix/01` … `/ch/01/mix/16` → buses 1–16. FX are usually fed from buses 13–16, but that is set on the console: check bus names in `osc_get_state` (`section` `bus`) and ask.
- X Air: `/ch/01/mix/01` … `/ch/01/mix/06` → buses 1–6; `/ch/01/mix/07` … `/ch/01/mix/10` → FX 1–4 (masters at `/fxsend/1` …). X Air sends have no on switch: off is `level` −90.
- Each send: `on`, `level`; odd-numbered sends also `type` (tap point), `pan`, `panFollow` (for the odd/even pair when the buses are linked). `mixing_sends` sets several in one call.

## Tap points (`type`)

| Use | `type` | Why |
|---|---|---|
| Wedges, in-ears | `"PRE"` | Before the fader: moving a channel for the hall doesn't change the monitors; still after EQ and dynamics |
| Monitors that should not follow the hall's EQ | `"<-EQ"` | Before EQ (rare; costs you a separate monitor EQ) |
| Reverb, delay | `"POST"` | After the fader: the effect follows the channel fader |
| Subgroup (X32) | `"GRP"` | Follows the fader like a group; see `mixing-busses` |

## Workflow

1. Read the bus: name, fader, mute, its EQ and dynamics, and the sends feeding it (`osc_get_parameter` with a list of send addresses such as `/ch/05/mix/03/level`).
2. Ask the musician what they need: "more of me", "less of the guitar". Turn down what they don't need before turning up what they do.
3. Change sends 2–3 dB at a time. Watch the bus meter (`osc_get_meters` `bus`): wedge buses peak under −6 dBFS.
4. After each change near a vocal or pulpit mic, ask whether it rings.

## Starting mixes

Send levels relative to the lead vocal at 0 dB.

| Musician | Mostly | Some (−6…−10 dB) | Little or none |
|---|---|---|---|
| Lead singer, worship leader | own vocal | keys or guitar (pitch), kick, snare | bass, cymbals |
| Backing vocalist, choir | own vocal, lead vocal | chordal instrument | drums |
| Drummer | kick, bass, lead vocal, click/playback | snare, guitar | toms, overheads |
| Bassist | kick, bass | snare, lead vocal, hi-hat | keys pads |
| Guitarist | own guitar (if not loud on stage), lead vocal | kick, snare | other guitar |
| Keys | own keys, lead vocal | kick, bass | guitars |
| Preacher, reader | other speakers' mics, the song leader | playback | own mic (feedback) |

## In-ears

- Use a linked stereo bus pair (`/config/buslink/7-8` `"ON"`) and pan each send so the image matches the stage (drums wide, vocals centre). Add a little reverb send so the mix doesn't feel dry and isolated.
- Protect hearing: put a limiter on the bus (`dyn/ratio` `"20"`, `dyn/attack` 0, `dyn/release` 50, threshold about 6 dB under the bus's loud peaks) and never raise an in-ear bus fader more than 3 dB in one move.
- Musicians who mix themselves on a P16 or a phone app: still set a sane starting mix.

## FX sends

`"POST"`, with the channel send at −10…0 dB and the effect's level set with the return fader (`mixing-fx`). Keep kick, bass, speech and playback out of reverbs unless asked.

## Verify and roll back

- Bus meters in range, read a few times through a song. If something rang, the analyser on that bus (`osc_get_rta`, or an analyser recording and `osc_generate_spectrogram_png`) shows it as a bright line at one frequency.
- Undo one change: `osc_undo_change` (change ids from `osc_list_changes`). A musician who preferred the old mix: `osc_list_changes` shows everything you moved; undo those changes, newest first.
