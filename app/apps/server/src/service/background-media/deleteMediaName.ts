import { getRawDatabase } from '../../db'

/** Forgets a deleted gallery file's name. */
export function deleteMediaName(mediaId: string): void {
  getRawDatabase()
    .query('DELETE FROM gallery_media_names WHERE media_id = ?')
    .run(mediaId)
}
