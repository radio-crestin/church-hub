import {
  getDatabase,
  musicFiles,
  musicFolders,
} from '../../../../../../server/src/db'
import { SAMPLE_HYMNS } from '../../../music/sampleHymns'

const FOLDER = '/demo/Sample Hymns'

/**
 * The demo's music library: the sample hymns a new church PC's library
 * starts with, in their folder. The page plays their sound
 * (DemoMusicSound), the demo's player keeps their time (demoAudioServer).
 */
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
      SAMPLE_HYMNS.map(({ filename, title, artist, duration }, i) => ({
        filename,
        title,
        artist,
        duration,
        folderId: folder.id,
        path: `${FOLDER}/${filename}`,
        album: 'Sample Hymns',
        trackNumber: i + 1,
        format: 'mp3' as const,
      })),
    )
    .run()
}
