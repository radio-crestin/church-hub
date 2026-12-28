# Bringing AI Mixing's recordings
How Mixing › Recordings › Import brings the multitrack recordings made in AI Mixing (CH-383). Its virtual mixer's setup is in `broadcast-mix.md`.

## What comes
- **Where they are.** AI Mixing keeps them in `ai-mixing/recordings` in the user's app-data folder (`%APPDATA%`, `~/Library/Application Support`, `~/.local/share`), one folder each: `recording.json`, `notes.json`, and a mono WAV per track in `tracks/`. Import looks there by itself; for ones copied from another computer, open the `recordings` folder, the one around it, or one recording's own.
- **As it was.** Name, date, tracks with their names and mixer channels, notes at their moments, channel names, USB routing, a listen's take. It keeps AI Mixing's id, so one already here is never brought again; one whose import was cut short is brought from the start.
- **What is lost is said, not hidden.** A track whose file is gone is left out and named, its notes becoming notes on the whole take. A take cut off by a crash comes with every sample in its files, whatever their headers say, and is marked interrupted. A lost `recording.json` is made up from the folder's and the files' names.
- **One with nothing to hear never comes.** AI Mixing kept takes with only silence on every track (nothing came in), and some whose files are gone or can't be read. The dialog lists them with the reason, and they can't be chosen. To know, `hasSound` looks for one sample over -70 dBFS: first in 64 places over the take, then, only when all are silent, through to the end. The answers are kept while the server runs.

## Those brought before that check
As the server starts, `repairImports` looks once at each recording brought from AI Mixing that was never checked (`imported.silent` undefined). A track missing or shorter here than in AI Mixing's folder, or with nothing in it where AI Mixing's own has sound, is copied again, beside its file and then over it, so the recording keeps its id, name and notes and is never a second one; nothing is copied without room for it (the recording says so, and is looked at at the next start). When AI Mixing's folder isn't there (an unplugged disk), nothing is decided and it is looked at at the next start. One that is silent in AI Mixing too is marked `silent`: its row and the player say that there is no sound in it.

## A waveform that takes minutes
A long service is several GB to read before it can be drawn, longer than a request may wait. `recording_waveform` answers at once with the tracks read so far, the reading goes on in a helper, and a `waveform` event tells the pages as tracks come. The lanes say what blank would hide: still reading, silent, very quiet (at or under -48 dB, too low to draw), or a file that can't be read.

## Why the sound is copied
Used in place, it would go silent when AI Mixing is removed or when the recording is deleted there; hard links would let one app change the other's files, and don't work across disks. So `copySound` copies the samples byte for byte, under Church Hub's own header (right past 4 GB too). The dialog shows the space needed beside what is free, and 1 GB is always left.

## When it runs
Recordings are copied one after another, in 4 MB blocks. Ahead of each block (at most four times a second) `importHold` looks whether a service is live, or a recording runs here or in AI Mixing: starting is refused then, and an import under way waits, says why, and goes on by itself. Cancel keeps the recordings already over. AI Mixing's files are only ever read.

## Code and tests
- Server: `service/mixing/recordings/aiMixing/` and the tools `recording_import_ai_mixing_scan`, `recording_import_ai_mixing` and `recording_import_ai_mixing_cancel` (all `mixing.control`); `recording_list` gives the import under way as `aiMixingImport`.
- Client: `features/mixing/recordings/components/AiMixing*.tsx`.
- e2e: `mixing-recording-import-ai-mixing.api.spec.ts` and `mixing-recording-import-ai-mixing.spec.ts`, on made-up recordings (`helpers/ai-mixing-recordings.ts`). `mixing-recording-folder.api.spec.ts` and `mixing-recording-folder.spec.ts`: Show folder, also for files left in their own folder; on Windows the real Explorer's windows are read.
