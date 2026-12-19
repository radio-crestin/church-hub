---
description: Multitrack recordings and a virtual soundcheck - not in Church Hub yet; what to listen for, and what to do with the analyser recording meanwhile.
argument-hint: "[record|stop|analyze|play] [recording or song]"
---

# Multitrack recordings and virtual soundcheck

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Church Hub can't record or play back audio yet: recording every input as its own track over the console's USB, importing a session recorded elsewhere, playing the tracks back through the channels (a virtual soundcheck), and the console's changes on a recording's timeline all come later. Say so plainly, then do what works today.

## What works now
- **The analyser and levels over time:** `osc-record` (`osc_start_rta_recording`, `osc_stop_rta_recording`, `osc_generate_spectrogram_png`, `osc_generate_spectrogram`). Note the times the person names ("feedback in the chorus") yourself.
- **What changed during a song:** `osc_list_changes` lists every change with its time and who made it (the operator in the app, an agent, the saved mixes, the desk or X32-Edit / X Air Edit). Read it next to the spectrogram: a level jump at 2:14 may be a fader someone moved, not the band.
- **A recording made elsewhere** (the console's USB in a DAW, an X-Live card): the person can analyse the files with Python (`analyze-python`, `data_paths` for where files go).

## The know-how, for when the person records in a DAW
- Every input as its own track, the routing and channel names written down with the take; a send carrying a mix (main L/R, a bus) is not an input: never move it unless the person says so.
- X Air: USB 1–18; X32/M32: the X-USB card, up to 32. X32 switches inputs in blocks of 8: playing back through some channels silences the rest of their block.
- Analyse each track for peak, RMS, crest, clipping (and when it first clips), noise floor, how much it plays and its tone; find the sections where the band plays; use the loudest song to set gains before the next service (`mixing-input`) and a section to loop for a virtual soundcheck.
- Keep notes at their moment ("snare mic swapped", "feedback in the chorus") and read them before analysing a take.
