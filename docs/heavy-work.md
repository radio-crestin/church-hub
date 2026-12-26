# Heavy work: how no feature slows the others
The slides, the pages and the database all share the server's one thread. Anything that keeps it busy for more than a moment is felt on the projector, so heavy work never runs there.

## The rule
- **A slide comes first.** Next, previous, show and hide are answered from memory; they never wait for the database. The slide is saved just before its answer (`saveBeforeAnswer`, `db/writeSoon.ts`), so after a crash the one offered is the one that was on the screens (`service/interrupted-slide`). Only when a heavy job writes at that very moment does the answer go first, and the save right after that piece: a crash in between offers the slide from about 0.2 seconds before, measured with every heavy job at work, or a few seconds before while the whole library is replaced by a file.
- **Heavy work runs in a helper**: a process of its own, below the server's priority, started by `runHeavyJob` (`app/apps/server/src/service/heavy-work/`). Heavy means it may hold the thread for more than about 50 ms at a church's size (tens of thousands of songs): an import, a backup, a sync, a rebuild, a render, an analysis.
- **It writes in small pieces, in its turn** (`db/writeTurns.ts`): the app's saves go first, and wait at most one piece.
- **The disk is left alone during a service.** What is saved lands in the database's journal (its `-wal` file). Copying the journal into the database ends with a wait for the disk, and on Windows nobody can read the file meanwhile: on a slow disk the slides stood still for up to two seconds. So no connection copies it by itself. One job does (`db/checkpoint`), once nothing has been on the screens for five minutes, or when the journal reaches 512 MB.
- **The server's own saves take their turn too.** A request saves in its turn by itself (`saveInTurn`), but only for its first quarter of a second. Whatever saves later (after the internet, a device, a password hash or a helper answered) or without a request (a timer, a device's message) goes through `await saveInBackground(() => …)`, and many rows through `saveInPieces`. Saved directly while a helper writes, it would hold the slides until that piece is done.
- **What can't leave the server's thread is done in turns** (`utils/takeTurns.ts`): a song search reads what is in memory there, and stops every 15 ms. All such work, and every request that arrives, stands in one line (`utils/nextTurn.ts`): one piece in each round of the event loop, and a slide in between. What someone saves goes to its head.

## Adding a heavy job
1. Write the job in its feature's folder: `export const myJob: HeavyJob<Task, Result> = async (task, work) => …`. It opens its own database connection; what it knows comes from the task and the database, never from the server's memory.
2. Add it to `HEAVY_JOBS` (`heavyJobs.ts`), and call it with `runHeavyJob('my-job', task)`.
3. Write only through `work.write`, or `work.once` for a piece that must never be done twice. Keep a piece under about 100 ms. A write from code shared with the server goes through `saveInBackground`, which takes its turn in a helper too.
4. Work nobody asked for calls `work.rest()` between pieces and stops when a service is on; the timer that starts it checks `serviceInProgress()`.
5. The browser build runs the same job in its worker (`shims/runHeavyJob.ts`): use nothing there that a browser lacks, or keep the route PC-only.

## When it goes wrong
- A helper that says nothing for a minute, or crashes, is stopped and started again with the same task, up to three times. It must therefore be able to go on, or begin again, from any point: `work.once` gives back the first answer of a piece already written.
- Work that is quiet for longer on purpose says so first with `work.expect(ms)`; a job that mostly waits for the network runs inside `aliveWhile`.
- After the third time, whoever waited gets 503 `heavy_job_stopped`, and the page shows it in plain words with a way to try again. No other feature hears of it.
- A restore stops every job. What someone asked of the library they had (a delete, an import: `FOR_THIS_LIBRARY` in `runHeavyJob.ts`) is never done to the one put in its place; the rest starts again.
- `GET /api/heavy-jobs` lists what runs now. The log says `The server was held for … ms` whenever the server's own thread was busy for longer than it should be, with the requests under way and how long it was at work itself (little: it waited for the disk or a processor); `A save waited … ms for the database` when a direct save met a helper's write (move it to `saveInBackground`); and `<job> wrote for … ms at once` when a helper's piece was too long.

## The test that guards it
`app/apps/client/e2e/slides-under-heavy-work.api.spec.ts` changes slides while every heavy job runs, then breaks each job in turn, and fails when a slide takes too long or data is lost. It ends the server in the middle of it all too: a crash offers the last slide, a close offers none. A new heavy job is added there. `heavy-work-own-page.spec.ts` checks what the user sees: a job that stopped for good says so on its own page only, with "Try again", and automatic jobs wait while a slide is on. What takes a moment no request can hit (a restore, the app closing, a job stopped between two writes) is in `heavy-work-keeps-data.api.spec.ts`.
