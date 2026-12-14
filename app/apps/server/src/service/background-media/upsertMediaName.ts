import { getRawDatabase } from '../../db'

/** Keeps the name a gallery file was uploaded with. */
export function upsertMediaName(mediaId: string, name: string): void {
  getRawDatabase()
    .query(
      `INSERT INTO gallery_media_names (media_id, name) VALUES (?1, ?2)
       ON CONFLICT (media_id) DO UPDATE SET name = excluded.name`,
    )
    .run(mediaId, name)
}
