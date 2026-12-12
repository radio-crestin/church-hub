import { getRawDatabase } from '../../../../db'

/** Remembers the HLS URL of the stream that just got one. */
export function upsertLastHlsUrl(url: string): void {
  getRawDatabase()
    .query(
      `UPDATE livestream_hls_storage
          SET last_hls_url = ?, updated_at = unixepoch() WHERE id = 1`,
    )
    .run(url)
}
