---
description: Gain staging and input conditioning on X32/X Air - preamp gain, phantom, high-pass filter, polarity and time alignment. Use when setting up inputs, fixing levels that are too hot or too low, noise, or thin/boomy sources.
argument-hint: "[channel(s) or source, e.g. 'ch 1-8' or 'kick']"
---

# Input: gain, high-pass, polarity

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Good gain staging makes everything after it easier: the gate opens cleanly, the compressor's threshold means something, faders sit near 0 dB where they have the finest resolution.

## Before you start

- **Memory:** read `device_memory_get` (this console), `agent_memory_get` (how this church wants it mixed) and `room_memory_get` (the hall, its mics, who plays) before any change, and follow them; the person's edits win. Before you finish, one row per new finding: `device_memory_add_observation`, `agent_memory_add_observation` or `room_memory_add_observation`.
- **Show, then apply:** `map_highlight` the controls and the values you are about to set, so the person sees them in the app; `map_status` says whether they applied or dismissed it (never apply what they dismissed); `map_clear` when done.
- **Why:** the reasons behind these starting points are in `mixing-reference`; to check every input in turn, run the `line-check` or `stage-inputs` playbook if `list_playbooks` has it (`playbook_progress` at each step).

## Start from what is plugged in

- **Never assume channel = input.** On X Air any channel takes any input (`/ch/NN/config/insrc`); on X32 a channel's source is routed (`/ch/NN/config/source`). Gain and phantom belong to the input, not the channel: read the channel's source before stating gain or phantom, and name the socket ("Ch 1, input 9"). `mixing_input` finds the channel's preamp for you.
- **Ask for mic and DI models early**: one line for the person. Never infer a mic's type from its phantom or gain. What is on each channel (mic model, who or what it points at) goes in the room memory (`room_memory_add_observation`), with the date and the gain, polarity, delay or high-pass you set.
- **Monitors**: ask whom a wedge faces (the singers, the pulpit, the congregation). Bus and DCA names are a hint, not proof.
- **Speakers on buses** (not on the main): write it to the console memory; their EQ, limiter and level go on those buses.
- **People mix languages**: the glossary in `mixing-reference` before guessing a word.

## Workflow

1. **Read the strips.** `osc_get_state` with `section` `ch` (or the channels asked for), then `headamp`: names, sources, mic gain and phantom. Note which inputs are local preamps and which come from USB or stage boxes (for those, use `preamp/trim` on X32).
2. **Set gain with the source at its loudest** (the drummer hitting hard, the choir's loudest verse, the preacher raising their voice). Read `osc_get_meters` `input` 3–5 times a few seconds apart.
   - Target: average around −18 dBFS, peaks −12 to −6 dBFS. Never above −3.
   - Change gain in 2–3 dB steps on the input's preamp (`mixing_input` `gain`; X32 local input 1 is `/headamp/000/gain`, X Air input 1 is `/headamp/01/gain`). Lowering gain on a live channel also lowers its monitor sends and its level in the room: warn first, or move the fader the other way by the same amount.
3. **High-pass every channel** that has no useful lows (`preamp/hpon` `"ON"`, `preamp/hpf`). On X32, `preamp/hpslope` `"24"` for vocals and guitars, `"12"` for anything you want natural.
4. **Polarity** (`preamp/invert`): check pairs of mics on one source. Flip one, listen: keep the setting with more low end.
5. **Alignment (X32 only)**: `delay/on` + `delay/time` 0.3–5 ms on the closer mic, e.g. bass DI vs amp mic, or snare vs overheads, in 0.1–0.5 ms steps until the low end is fullest.

Phantom power: only for condensers and active DIs, the channel muted first, never ribbons; ask before switching it.

## Starting points

Ballpark preamp gain for typical mics; the meter decides.

| Source | Gain (dB) | Phantom | High-pass (Hz) | Notes |
|---|---|---|---|---|
| Kick in (dynamic) | +15…+25 | off | 30–40 or off | Out/sub mic: flip polarity vs the inside mic |
| Snare top (SM57) | +25…+35 | off | 80–100 | Snare bottom: invert, high-pass 150 |
| Toms | +20…+30 | off (clip-on condensers on) | rack 60–80, floor 50–60 | |
| Overheads (condenser) | +20…+35 | on | 100 (kit mic) to 200–300 (cymbals only) | Match both gains exactly |
| Hi-hat (condenser) | +20…+30 | on | 200–300 | |
| Bass DI (active DI) | +5…+20 | DI-dependent | 30–40 | Amp mic: align to DI |
| Electric guitar (SM57 on cab) | +20…+35 | off | 80–120 | |
| Acoustic guitar DI / mic | +10…+25 / +30…+40 | DI/condenser on | 80–120 | |
| Keys, synths (line, DI) | −10…+10 | off unless the DI needs it | 30–60 (piano 40, pads higher) | Stereo: link the pair |
| Lead vocal (SM58-type) | +30…+45 | off | 80–100 male, 100–150 female | Quiet singers up to +50 |
| Backing vocals, choir mics | +30…+45 | condensers on | 120–200 | |
| Speech, pulpit (SM58 / gooseneck condenser) | +40…+55 | condenser on | 80–120 | Wireless: set the receiver's output level first, then the gain |
| Speech, broadcast mic (SM7B-type) | +45…+55 | off (on for condensers) | 80–100 | Inline booster: phantom on |
| Playback (laptop, phone, Church Hub's own audio) | −12…+5 | off | off or 20–30 | Already mastered: don't process |

## Verify and roll back

- Meters again: every channel in range, nothing hot or clipping in `osc_get_meters`. For many channels, record the analyser during the loudest song (`osc-record`) and check no strip clips.
- Undo a step: `osc_undo_change` (change ids from `osc_list_changes`).
