---
description: Analyse meters, the analyser, the change log and any files with Python (numpy, scipy, librosa, pyloudnorm, pandas, plotly; more with python_install; Rust with rust_env) and call every Church Hub mixing tool from a script, then show the result as a page in the app. Use for anything numeric or visual: loudness, spectra, comparing takes, trends, plans.
argument-hint: "[what to analyse or show, e.g. 'how the main level moved through the last service']"
---

# Analyse with Python, show it as a page

Follow Church Hub's mixing instructions: session, method, safety, values.

Request: $ARGUMENTS

Python is your playground: write a script, run it, look at the numbers, show them. Nothing here changes the console unless you call a tool that does, so it is always allowed.

## 1. The interpreter

`python_env` gives the interpreter (`python`), the libraries with versions and what each is for, and the status. Run every script with that interpreter (`"<python>" script.py`), never another Python. If it says it is missing, installing it needs the person's permission: they allow installs in Settings › Mixing › AI agents; then `python_env` installs it (a minute or two) while you carry on with the tools.

A library it lacks (madmom, essentia, crepe, noisereduce, pedalboard…): `python_install` with its PyPI name and what it is for (unless installs are turned off). It runs its author's code, so the person is asked first, as for a command. It stays across updates (`python_env` lists it as added); `python_uninstall` removes it. Use the tool, not `pip` or `uv` directly, so Church Hub remembers it. Prefer libraries with wheels for the installed Python: one that needs a compiler usually fails on the church's PC.

Which library for what:
- Loudness: `pyloudnorm` (integrated LUFS, BS.1770).
- Spectra, filters, peaks, delay and polarity: `scipy.signal` (Welch, cross-correlation, Butterworth).
- Music features (onsets, tempo, centroid, rolloff, contrast, flatness, chroma, mel and MFCC, pitch with `librosa.pyin`): `librosa`.
- Rooms (RT60 from an impulse response, simulation): `pyroomacoustics`, if installed.
- Tables, the change log over time: `pandas`; statistical plots: `seaborn`.
- Charts: interactive with `plotly`, static PNG with `matplotlib`.

## 2. The church_hub package

```python
import church_hub
m = church_hub.connect()          # every mixing tool as a method, as this agent
state = m.osc_get_state()         # JSON comes back parsed; a tool's error raises
levels = m.osc_get_levels()
changes = m.osc_list_changes()    # the change log: who changed what, when
```

Where Church Hub keeps files (recordings of the analyser, pages, workspaces): `data_paths`. Audio files the person brings (a recording from a DAW or an X-Live card) can be read with `soundfile` / `librosa` from wherever they are.

What works well today: sampling `osc_get_levels` / `osc_get_rta` over a song into a table; the analyser recordings (`osc_start_rta_recording` … `osc_stop_rta_recording`); the change log as a pandas DataFrame (who moves what, how often, which faders sit far from 0 dB); a multitrack recording's tracks (`church_hub.data.recording("latest")`, each track's WAV with its channel and tap).

mixcheck, the checks a mixing engineer makes by ear as numbers: `python -m church_hub.mixcheck latest --json` (or `from church_hub import mixcheck; mixcheck.check("latest")`), per track its role, level, tone, gate, compressor, high-pass and the instrument masking each voice. The `mix_check` tool runs it for you on a recording or a capture.

## 3. Rust, when Python is too slow

`rust_env` gives a stable cargo and rustc (the first time it installs, a few hundred MB, unless installs are turned off) and the environment to run them with. Put a project in the workspace (`scripts/<name>/`, `cargo new` there), read WAVs with the `hound` crate, run `cargo run --release -- <args>` with the env `rust_env` gives, and write results as JSON next to the script for a page. Python stays the first choice.

## 4. Show it

Show results as a page in the app, not a wall of text: `page_show` with a `title`, `kind` and `source`, and the numbers in `data`.
- `jsx`: a component, `export default function App({ data }) { … }`. React-style hooks run on Preact; it may import only `react` / `react-dom` (a page has no network), so draw charts with SVG. Keep the numbers in `data`, not in the code.
- `html`: a page or fragment; it reads `churchHub.data` (or `window.DATA`).
- Style with plain elements and Church Hub's colour variables (`var(--ch-fg)`, `var(--ch-fg-hint)`, `var(--ch-line)`, `var(--ch-panel)`): greys, light and dark follow the app; no gradients or rainbow colours.
- `page_render` returns how it looks, so you can check it before showing it. Improving a page: pass its `id` (from the first result or `page_list`; `page_read` gives its source back) so it updates in place instead of piling up new ones. `page_open` opens it for the person.

### Live pages

For something that changes while the person watches (meters, a ring-out view): `page_live_start` with the page's id and what the app pushes to it while it is on screen (`levels`, `state`, `changes`); `page_live_stop` ends it. In the page: `churchHub.useLive(name, initial)` (a hook, in JSX) or `churchHub.on(name, fn)`; `churchHub.read('state')` reads a mixing route once.

A page your own Python script serves (its own web server on `127.0.0.1`, with buttons that call it): `page_live_start` with `port`, the server's `pid` and a `title`; every device opens it at the returned `path`, so use relative links only. Only an agent on this computer (or an administrator) may do this; `page_live_stop`, or the script ending, stops it.

A good page: a title that says what it shows, the one number that matters first (e.g. "Vocal sits 4 dB under the band"), the chart, then a short table, and what you'd change next. Units on every axis (dBFS, LUFS, Hz, ms).

## 5. Keep it

Mixing keeps a workspace folder for analyses (`workspace_get`: where, and its history, newest first); the person opens it from the app (`workspace_open` from here).
- Before an analysis, read the history: last time's results are what this time is compared with ("the vocal is 2 dB brighter than on 2026-10-12").
- Each analysis worth keeping gets its own dated folder in the workspace's history (e.g. `2026-10-23 1530 vocal-eq/`): the results (JSON or CSV), the plots, and the script itself, so it can be run again. Scripts worth running again go in `scripts/`.
- The memory stays the short list of findings (`*_add_observation`); the workspace holds the evidence.

## 6. Then act

Analysis informs moves; moves still follow the method and the safety rules (small steps, `map_highlight` first, ask before the risky ones). Check before and after with the same script, and show both on the page.
