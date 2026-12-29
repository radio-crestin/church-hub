# The Behringer WING in Mixing

Church Hub drives a Behringer WING, WING Compact and WING Rack like the X32 and the X Air (CH-438). It was built from Behringer's [WING Remote Protocols 3.1.0](https://cdn-media.empowertribe.com/2106004e217b8eb2639d93672823eef5/WING_Remote-Protocols-3.1-03.pdf) and tested on a WING simulated from that document. **It was never tried on a real WING**: the last section lists what only one can prove.

## One way for every mixer

Everything above the drivers speaks one language: Church Hub's addresses (`/ch/01/mix/fader`, `/ch/01/dyn/thr`), units (dB, Hz, ms) and words (`ON` is unmuted, -90 dB is -∞). A driver translates it to its mixer (`ConsoleDriver`, `packages/mixer-osc/src/device/console-driver.ts`).

- **What a mixer has** (effect slots, mute groups, extra mains, its own scenes, Host FX…) is `mixerTraits` (`service/mixing/family/`), sent with the mixer's status. A page or a tool asks what the mixer has, never which mixer it is.
- **Blocks that load models** (an X Air's or a WING's effect; a WING's gate, EQ, compressor and tone filter) are `modelBlocks` (`service/mixing/console/`): what a model's controls are, and what loading another resets, so one undo puts the old one back as it was. A control is known by its number (`dyn/par/02`), and another model's second control is another thing: the change log and the automations keep which model it is of and what that calls it (`namedSetting`), and it is never written onto another (`heldValues`).
- **The X32 and the X Air send what they always sent**: `e2e/mixing-families-unchanged.api.spec.ts` compares every address, label, range and message with a recording made before the WING came.

## Connections

| For | How | Port |
| --- | --- | --- |
| Finding it | UDP `WING?`, answered with its name, model and firmware | 2222 |
| Reading and writing | OSC over UDP | 2223 (the address Church Hub saves) |
| Changes made on the desk or in another app, and meters | the WING's own protocol: TCP, meters back over UDP | 2222 (one below the OSC port) |

A WING tells only **one** OSC app about changes (the last that subscribed), so Church Hub uses its own protocol for them, which several apps can share, and falls back to the OSC subscription when that connection is refused (its remote lock). No levels come then: the status says so (`noLevels`), and the mixer's name on the desk and its settings page tell the person.

Its changes are heard **before** its strips are read (`ConsoleDriver.listen`), on the first connection and each time it was gone: then over a new connection of its own, since the old one may be dead without having said so, and over the subscription until that one has said its parameters' numbers. When that connection ends with no subscription in its place, changes made just before may have been told to nobody (a remote lock may let Church Hub in and end the connection a moment later): the strips are read again before the WING counts as connected, and the next connection takes over from the subscription only once it has stayed open a minute, so a WING that ends each one isn't read again and again. A read that a strip never answered is made again before the WING counts as connected: every WING has all its strips. On every mixer, what is heard or written while a read runs is newer than that read and stays (`readKeepingChanges`).

## Names

| Church Hub | WING |
| --- | --- |
| `/ch/01`–`40`, `/auxin/01`–`08`, `/bus/01`–`16`, `/mtx/01`–`08` | `/ch/1`–`40`, `/aux/1`–`8`, `/bus/1`–`16`, `/mtx/1`–`8` |
| `/main/1` (the main), `/main/2`–`4` (extra mains) | `/main/1`–`4` |
| `/dca/1`–`16`, `/fx/1`–`16`, `/config/mute/1`–`8` | `/dca/1`–`16`, `/fx/1`–`16`, `/mgrp/1`–`8` |
| `/headamp/001`–`024`, `101`–`148`, `201`–`248`, `301`–`348` | the preamps of the local inputs and of stageboxes A, B, C |
| `mix/01`–`16`, `mix/mx1`–`8`, `mix/lr` and `mix/m2`–`m4` | a channel's sends to buses, matrices and mains |
| `config/srcgrp` + `srcin`, `altgrp` + `altin`, `altsrc` | a channel's main and alternative source, and which one plays |
| `/routing/local/01/grp` + `in`, `/routing/usb/01/…` | what an output carries |
| `gate/mode`, `eq/mode`, `dyn/mode`, `tool/mode`, then `…/par/01`… | the model a block holds, and its controls |

DCA and mute group membership is a tag in the strip's `tags` (`#D3`, `#M2`). The numbers, ranges and choices of a model's controls come from the mixer itself (`,b dd`), so a firmware with new models works too.

Values are read on their control's own scale. The document gives two scales for a few controls and the WING its own once asked, and its texts round (13.6 is "14"), so numbers less than a step apart are one position (`diffLines`). A value remembered from before is brought onto the scale when it is used (`knownValue`), and the scale is asked for before the first write (`learnScale`), so a write that moves nothing is logged as nothing. A whole WING is some twelve thousand parameters: its catalogue, a read and a comparison are made in pieces of 8 ms (`pacer`).

## What works, and what waits

- Strips, sends, EQ, gate, compressor, inserts, effects, DCAs, mute groups, preamps, input patch, outputs, meters; changes made on the desk; Changes and Undo; snapshots and backups; automations; the agents' tools.
- The scenes of the show open on the WING: listed and loaded, with a backup first and one undo. They are saved and named on the WING.
- USB sound (48 channels): recording (each channel's input on a send of its own, both sides of a stereo one, never a send that carries a mix), playing back into the channels, the livestream's mix, listening to a mix or a channel. Every patch goes back when it ends.
- **Hidden for now**: Host FX, measuring the room and ringing it out, and setting the whole mixer up. They rewire a mixer the most, so they wait until a real WING has been tried. The server refuses them too (`requireMixerFeature`).
- Its analyser can't be pointed at a strip from here, and its X AIR Edit-like preferences aren't offered.

## What only a real WING can prove

Try these read-only first, on a WING nobody is using.

1. It answers `WING?` on the network, and a Compact and a Rack with which model names.
2. Its own protocol tells every connected app about changes, not only one.
3. Dumps (`<node> ,s *`) and definitions (`,b dd`) come for every node Church Hub reads, quoted as the document shows, and a whole scene in a few seconds.
4. `#M1`–`#M8` are the tags of the mute groups (the document names only `#D`; a Behringer forum page says so).
5. The scale of the meters and the sign of the gain reductions.
6. Whether loading a model resets its controls to their defaults, as on an X Air.
7. `GO` loads the show's scene `$actionidx` points at, and `$actidx` then says so.
8. `altsrc` follows the WING's global Main/Alt switch.
9. The sides of a stereo source are its odd and its even number, and both have the mode `ST`.
10. The name of its sound card on Windows, macOS and Linux holds "WING".
