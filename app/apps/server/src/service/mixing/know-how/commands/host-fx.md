---
description: Effects on the computer (host FX) over the console's USB - routing a slot, the chain of effects it runs (built-in or the person's own plugins), presets, parameters and song recall, its status and latency; the know-how (send or insert, which effect for which job, latency, plugin checks).
argument-hint: "[job or plugin, e.g. 'vocal plate on bus 5' or 'my Valhalla on the vocals']"
---

# Host FX: effects on the computer

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Church Hub routes a Host FX slot over the console's USB, and runs a chain of up to 8 effects in it on this computer: built-in ones (`host_fx_effects`) or the person's own VST3/CLAP plugins once an administrator allows them. The console's own FX rack (`mixing-fx`, `mixing_fx`, `mixing_sends`) stays the fallback.

## Routing a slot

1. `host_fx_routing_plan` (kind, bus or channel, returnTo, name): show the person every change (address, from, value, purpose), the notes and the warnings. Nothing is written.
2. Ask. A plan with `occupied` lands on a channel in use: say what it carries; `confirm: true` only after they say it can go. `needsChoice` / `needsReturnChoice`: no USB send or pair is free: let them pick, then plan again with `usbSend` / `usbReturn`. `conflicts`: it would break another slot: don't apply.
3. `host_fx_routing_apply` writes it as one change set (`groupId`); `osc_undo_change { groupId }` undoes it. Your changes pass the safety rules: what they held back is in `skipped` (the slot is incomplete).
4. `host_fx_routing_status`: `ok`, or `lost` after a scene load or a reboot (`problems` says what, in words): offer to plan and apply it again.
5. `host_fx_ping_routing` (`run`) times the slot's round trip through the console (the return muted, then put back); `plan` shows the loop first.
6. `host_fx_routing_remove` puts back every value the slot overwrote, as one change set; its effects stop with it.

## Effects in a slot

1. Find the effect: `host_fx_find` with the situation in words ("lead vocal reverb for a ballad", "too sibilant"), or `host_fx_effects` (each effect's use, notes, parameters and presets; it works without the engine running).
2. `host_fx_add` (slotId, effect, preset, position) puts it in the slot's chain, in signal order: on an insert, dynamics before colour before space. The engine runs a slot while it has effects.
3. `host_fx_set` (slotId, effectId, preset / params / bypass) changes one effect, smoothed. Tempo delay: set `bpm` from the song's tempo. `host_fx_params` and `host_fx_presets` list what an effect has; `host_fx_remove` takes one out.
4. `host_fx_slots` shows each chain with its meters (gain reduction), CPU and latency, and why a slot doesn't run.
5. A song that sounds right: `song_save_host_fx` (the song on screen, or songId) keeps its chains; `song_recall_host_fx` sets them back when the song comes again. Effect changes are not in the console's change log: say what you changed.

Installed plugins: `host_fx_plugins` lists them once an administrator turned them on (`host_fx_settings`) and scanned (`rescan`, theirs to do: it runs the plugins' code). Then use them in `host_fx_add` by name; `host_fx_editor` opens a plugin's own window, `host_fx_preset_save` saves its settings as a preset. The voice isolator needs files an administrator downloads first (`host_fx_voice_isolator`).

## Send or insert

- **Send:** a bus (on X Air also an FX send) goes out a USB send, the effect comes back on a USB return into a channel (X Air also the aux return or an FX return, stereo), which is then sent to the main mix. Reverbs and delays are sends, stereo.
- **Insert:** a channel's raw input goes out and the channel plays the effect instead, before its EQ and fader. Dynamics and saturation on one source are inserts.
- Changing routing on a console is a system change: show every step and ask; never during a service; put back exactly what was there before.
- X Air: use a free USB send (never one a named channel or a recording uses); an FX return can take a USB pair instead of its effect, freeing all 16 channels. X32 switches USB inputs in blocks of 8: the other channels of that block hear the card.

## Which effect for which job

| Job | Console FX | Host FX on the computer |
|---|---|---|
| Lead vocal reverb | Plate `PLAT` / Vintage Room | `plate` (Lead vocal); `hall` for slow songs |
| Vocal delay | Stereo Delay `DLY`, tempo by hand | `tempo-delay`, its repeats ducking under the words (`bpm` from the song) |
| Slapback | `DLY` set short | `slapback` |
| Drum room / snare | `AMBI` / `ROOM` | `room`; `plate` (Snare plate) on its own send |
| Doubling a vocal | `CRS`, `PIT` | `chorus`, `aw-doublelay` |
| Bus glue, limiting | inserts (X32 slots 5–8) | `bus-comp`, `limiter`, `saturator`, `aw-totape8` |
| Air, tone | Enhancer, graphic EQ | `aw-air4`, `aw-baxandall2` |
| Ambient swell (worship pads) | Large hall, long decay | `aw-galactic3` |

## Latency and live checks

- Reverbs and delays on a send add only the USB round trip (about 3–5 ms, harmless on a reverb). An insert on one of several drum mics puts it that much behind the others: fine on a vocal, think twice on drums.
- A plugin must keep up in real time: missed blocks play dry or silent. Watch its CPU, late blocks and allocations on the audio thread before the service; if they grow, offer a built-in effect.
- Use computer effects only when the computer stays on for the whole service, and keep a console reverb on a spare slot, muted, as the fallback.
