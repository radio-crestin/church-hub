export interface ExportSongsTask {
  /** Every song when null. */
  categoryId: number | null
}

/** What the export's helper tells the server. */
export type ExportSongsNews =
  /** It starts, or starts again after a stop: what came before is dropped. */
  | { type: 'start' }
  /** The next songs, as a JSON list. */
  | { type: 'songs'; json: Uint8Array }
