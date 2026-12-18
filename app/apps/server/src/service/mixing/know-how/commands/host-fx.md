---
description: Effects on the computer (host FX) over the console's USB - routing a slot, its status and latency; the know-how (send or insert, which effect for which job, latency, plugin checks) and what to do with the console's own FX meanwhile.
argument-hint: "[job or plugin, e.g. 'vocal plate on bus 5' or 'my Valhalla on the vocals']"
---

# Host FX: effects on the computer

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Church Hub routes a Host FX slot over the console's USB; the effects that run in it (built-in ones, the person's own VST3/CLAP plugins) come later. Say so plainly: until then do the sound with the console's own FX rack (`mixing-fx`, `mixing_fx`, `mixing_sends`).

## Routing a slot

1. `host_fx_routing_plan` (kind, bus or channel, returnTo, name): show the person every change (address, from, value, purpose), the notes and the warnings. Nothing is written.
2. Ask. A plan with `occupied` lands on a channel in use: say what it carries; `confirm: true` only after they say it can go. `needsChoice` / `needsReturnChoice`: no USB send or pair is free: let them pick, then plan again with `usbSend` / `usbReturn`. `conflicts`: it would break another slot: don't apply.
3. `host_fx_routing_apply` writes it as one change set (`groupId`); `osc_undo_change { groupId }` undoes it. Your changes pass the safety rules: what they held back is in `skipped` (the slot is incomplete).
4. `host_fx_routing_status`: `ok`, or `lost` after a scene load or a reboot (`problems` says what, in words): offer to plan and apply it again.
5. `host_fx_ping_routing` (`run`) times the slot's round trip through the console (the return muted, then put back); `plan` shows the loop first.
6. `host_fx_routing_remove` puts back every value the slot overwrote, as one change set.

## Send or insert

- **Send:** a bus (on X Air also an FX send) goes out a USB send, the effect comes back on a USB return into a channel (X Air also the aux return or an FX return, stereo), which is then sent to the main mix. Reverbs and delays are sends, stereo.
- **Insert:** a channel's raw input goes out and the channel plays the effect instead, before its EQ and fader. Dynamics and saturation on one source are inserts.
- Changing routing on a console is a system change: show every step and ask; never during a service; put back exactly what was there before.
- X Air: use a free USB send (never one a named channel or a recording uses); an FX return can take a USB pair instead of its effect, freeing all 16 channels. X32 switches USB inputs in blocks of 8: the other channels of that block hear the card.

## Which effect for which job

| Job | Console FX (today) | On a computer (later) |
|---|---|---|
| Lead vocal reverb | Plate `PLAT` / Vintage Room | A dense vocal plate; a hall for slow songs |
| Vocal delay | Stereo Delay `DLY`, tempo by hand | A tempo delay whose repeats duck under the words |
| Slapback | `DLY` set short | A slapback |
| Drum room / snare | `AMBI` / `ROOM` | A drum room, a snare plate |
| Doubling a vocal | `CRS`, `PIT` | A doubler/chorus |
| Bus glue, limiting | inserts (X32 slots 5–8) | A bus compressor, a true-peak limiter, tape/console colour |
| Air, tone | Enhancer, graphic EQ | Gentle air and Baxandall-style EQs |
| Ambient swell (worship pads) | Large hall, long decay | An ambient reverb |

## Latency and live checks

- Reverbs and delays on a send add only the USB round trip (about 3–5 ms, harmless on a reverb). An insert on one of several drum mics puts it that much behind the others: fine on a vocal, think twice on drums.
- A plugin must keep up in real time: missed blocks play dry or silent. Watch its CPU, late blocks and allocations on the audio thread before the service; if they grow, offer a built-in effect.
- Use computer effects only when the computer stays on for the whole service, and keep a console reverb on a spare slot, muted, as the fallback.
