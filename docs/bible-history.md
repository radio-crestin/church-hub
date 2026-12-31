# The Bible history
How the verses shown on the screens are kept, and how to put lost ones back.
Open it before you change `bible_history`, or when a church's old verses are missing.

## What is kept
- One row for a verse and translation in `bible_history`, with the last time it was shown: showing it again gives it a new date, and the words and ids it has now (`addToHistory.ts`). A verse is known by its translation's abbreviation, book name, chapter and verse, never by ids: a Bible installed again gives others. It stays on this computer, it isn't synced.
- Nothing removes rows but Clear, which asks first. Clearing and adding need `control_room.control`. Up to v0.1.128 each close of the app emptied it.
- Every verse is kept, with no limit: a Bible has 31,102 verses, so a translation shown whole is 7 MB on disk. A church's year is about 3,000 rows (0.6 MB).
- Reading it all takes 4 ms at 3,000 rows and 47 ms at 20,000, on the server's one thread. So the client puts a verse shown here in its cache, and reads it all again only a minute after the last time, or when the server's `total` says another device showed or cleared some (`useBibleHistory.ts`).

## Put old verses back
`app/scripts/restore-bible-history.ts` adds the verses of older databases, each once with its last date. It changes nothing that is newer, never writes to the old files, and a second run does nothing. It can run while the app is open: it holds the database for some milliseconds.

It needs only itself, the old files and Church Hub's server program, which acts as Bun when `BUN_BE_BUN=1` is set. On Windows, in PowerShell:
```powershell
$bun = (Get-Process church-hub-sidecar | Select-Object -First 1).Path
$env:BUN_BE_BUN = '1'
& $bun --version    # Bun's version; anything else: stop
& $bun .\restore-bible-history.ts --into "$env:APPDATA\church-hub\app.db" C:\backups\old\app.db            # only counts
& $bun .\restore-bible-history.ts --into "$env:APPDATA\church-hub\app.db" --apply C:\backups\old\app.db    # writes
Remove-Item Env:BUN_BE_BUN
```
Without `BUN_BE_BUN` the program starts as a second Church Hub, so set it first. Then reload the app's page.

- A source is an `app.db`, or a database of rows collected from several (`found`, described in the script). Give more than one at once, in any order.
- Each run writes a report next to it: the history as it was, what was added, and every row left out with the reason.
- For a copy of a database in use, take `app/scripts/snapshot-db.ts`. Copying `app.db` and its `-wal` as files can give a damaged one.
- Before a computer goes from v0.1.128 or older to a newer version, take that copy: the old version empties the history as it closes for the update.
