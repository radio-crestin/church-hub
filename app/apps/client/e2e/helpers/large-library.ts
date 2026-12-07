import { execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'

/** About a real large church's library: 28,000 songs, ~6 slides of ~165 characters each. */
export const LARGE_LIBRARY_SONGS = 28_000
const SLIDES_PER_SONG = 6
const VERSE =
  'Îndurare și har, Doamne, ține-ne aproape în ziua cea rea, ' +
  'sub aripa Ta găsim odihnă, lumina Ta ne călăuzește pe cale.'

/**
 * Tops a stopped server's library up to `total` songs (a fresh install
 * already has its sample hymns), the new ones in one category, straight in
 * SQLite (the API would take minutes); the app's own triggers record every
 * row for the first cloud upload.
 */
export function seedLargeLibrary(
  databasePath: string,
  total = LARGE_LIBRARY_SONGS,
) {
  const db = new DatabaseSync(databasePath)
  try {
    const { count } = db
      .prepare('SELECT COUNT(*) AS count FROM songs')
      .get() as {
      count: number
    }
    const songs = Math.max(0, total - count)
    db.exec('BEGIN')
    const category = db
      .prepare('INSERT INTO song_categories (name) VALUES (?) RETURNING id')
      .get('Biblioteca mare') as { id: number }
    const song = db.prepare(
      'INSERT INTO songs (title, category_id, author) VALUES (?, ?, ?) RETURNING id',
    )
    const slide = db.prepare(
      'INSERT INTO song_slides (song_id, content, label, sort_order) VALUES (?, ?, ?, ?)',
    )
    for (let n = 0; n < songs; n++) {
      const { id } = song.get(`Cântarea ${n}`, category.id, 'Autor') as {
        id: number
      }
      for (let s = 0; s < SLIDES_PER_SONG; s++) {
        slide.run(id, `<p>${n} ${s} ${VERSE}</p>`, `V${s + 1}`, s)
      }
    }
    db.exec('COMMIT')
  } finally {
    db.close()
  }
}

/** A process's resident memory in MiB (macOS and Linux), or null when it is gone. */
export function residentMiB(pid: number): number | null {
  try {
    const kib = Number(
      execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], {
        stdio: 'pipe',
        timeout: 2_000,
      }).toString(),
    )
    return kib > 0 ? Math.round(kib / 1024) : null
  } catch {
    return null
  }
}
