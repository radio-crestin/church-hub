---
description: Make and set up a virtual mixer - Church Hub's own mix of this computer's sound inputs (microphones, line in, USB sound cards, the console over USB) for OBS, the livestream or headphones, with a console or with none. Load when someone wants a mix without a console, a separate mix for the stream, or their microphone in OBS.
argument-hint: "[what it is for, e.g. 'the stream' or 'the youth room']"
---

# Virtual mixer

Follow Church Hub's mixing instructions: session, method, safety, values.

Goal: $ARGUMENTS

A virtual mixer mixes on this computer: channels, groups, effects buses and a Master, each with inserts, its loudness steered to a target. It never writes to the console. One is there from the start (id `virtual`); more can be saved; one plays at a time, and switching another on takes the place of the one that plays, also where it goes.

1. `list_mixers`: which there are, which plays, what is set up. Use the one there is; make another only for another job (another room, another set of microphones).
2. `mixer_inputs`: what can go in, with the channels each would make. Something is missing: ask the person to plug it in, then `refresh`. Ask which microphone is which when the names don't say it.
3. `mixer_create` with a name and those inputs, or `broadcast_channel_add` for more in one that exists. A console's inputs keep their names and follow its mutes; the computer's own are always on.
4. Set it up with the `broadcast_*` tools, always with its `mixer` id: names (`broadcast_channel_rename`), level, pan, trim, group (`broadcast_channel_set`), effects (`broadcast_effects`, `broadcast_insert_add`), buses and Master (`broadcast_bus_set`). A voice: high-pass, a gentle compressor, a de-esser if it hisses. Keep a stereo pair hard left and right.
5. `broadcast_enable`, then `broadcast_status`: each channel's peak while someone speaks (-18 to -10 dBFS), the loudness against its target, `cards` (one that is `lost` was unplugged or is used by another program). `broadcast_diagnose` says why a channel is silent.
6. Where it goes: `obs_sound_set` with `source: church-hub` and its `mixer` id puts it in OBS and mutes what would be heard twice; `obs_connect` first when OBS isn't connected. An empty mix is refused; never leave OBS on a silent one. `obs_sound_put_back` returns OBS's earlier sound. Ask before you change what OBS plays.
7. A setup worth keeping: `mixer_configuration_save` under a name (`mixer_configuration_update` renames it, `mixer_configuration_delete` removes it, `mixer_configuration_apply` brings it back).
8. Say what you made and that Changes undoes it. Remove a mixer (`device_remove`) only when the person asked.

On air, only a person adds, removes or switches a mixer or its inputs: prepare the change and tell them.
