# The history of songs shown
How the songs shown on the screens are kept, and how to put older ones in.
Open it before you change `songs_shown`, or when a church's old showings are missing.

## What is kept
- One row for each showing in `songs_shown`: the song's uuid and title, and the time (`app/apps/server/src/service/songs-shown/`). The song isn't linked to its row in the library, so a song deleted, synced or imported again keeps its history.
- It is written where a showing is counted (`countSongPresentation`). The same song shown again within 3 hours, with no other in between, is one showing.
- Nothing removes rows but Clear, which asks first and needs `control_room.control`. It stays on the computer that shows the songs, it isn't synced.
- No limit: a church's year is about 2,000 rows (0.2 MB). It is read 50 at a time; a search reads every title (a few ms).
- Before this history (up to v0.1.129) the app kept only a count and the last showing of each song (`songs.last_presented_at`). The first start puts those last showings in (`add-songs-shown.ts`). The others have no date in the database.

## Put older showings in
Each old copy of a database holds the last showing of each song at that time, so several copies give several dates. `app/scripts/restore-songs-shown.ts` adds them, each once. It never changes a row that is there or an old file, and a second run does nothing. It can run while the app is open.

It runs like the Bible history's script: `docs/bible-history.md` says how, with Church Hub's own program as Bun.
```powershell
& $bun .\restore-songs-shown.ts --into "$env:APPDATA\church-hub\app.db" C:\backups\songs.sqlite            # only counts
& $bun .\restore-songs-shown.ts --into "$env:APPDATA\church-hub\app.db" --apply C:\backups\songs.sqlite    # writes
```
- A source is an older `app.db`, or a database of rows collected from several (`shown`, described in the script). Give more than one at once, in any order.
- A row from before songs had a uuid goes to the one song with its title. With none or several it is left out and listed: never guessed.
- Each run writes a report next to it: the history as it was, what was added, and every row left out with the reason.
- Start the updated Church Hub once first: it makes the table.
