import {
  getDatabase,
  musicFiles,
  musicFolders,
} from '../../../../../../server/src/db'

const FOLDER = '/demo/Sample Hymns'

/**
 * The sample hymns a new church PC's library starts with
 * (app/tauri/resources/sample-music, seed-music.ts), as their tags read.
 * The demo plays none of their sound: its player only keeps their time.
 */
const SAMPLE_HYMNS = [
  {
    filename: '01-amazing-grace.mp3',
    title: 'Amazing Grace',
    artist: 'United States Air Force Band, Strolling Strings',
    duration: 125,
  },
  {
    filename: '02-ein-feste-burg-ist-unser-gott.mp3',
    title: 'Ein feste Burg ist unser Gott',
    artist: 'Wolfgang Kindl',
    duration: 58,
  },
  {
    filename: '03-nearer-my-god-to-thee.mp3',
    title: 'Nearer, My God, to Thee',
    artist: 'United States Air Force Band, Ceremonial Brass',
    duration: 153,
  },
]

/** The demo's music library: the sample hymns, in their folder. */
export function seedDemoMusic(): void {
  const db = getDatabase()
  const folder = db
    .insert(musicFolders)
    .values({
      path: FOLDER,
      name: 'Sample Hymns',
      fileCount: SAMPLE_HYMNS.length,
      lastSyncAt: new Date(),
    })
    .returning({ id: musicFolders.id })
    .get()
  db.insert(musicFiles)
    .values(
      SAMPLE_HYMNS.map((hymn, i) => ({
        ...hymn,
        folderId: folder.id,
        path: `${FOLDER}/${hymn.filename}`,
        album: 'Sample Hymns',
        trackNumber: i + 1,
        format: 'mp3' as const,
      })),
    )
    .run()
}
