/** How long a deleted row can still come back (its Undo), and how many are kept. */
const KEPT_MS = 10 * 60 * 1000
const KEPT = 20

/**
 * Rows deleted moments ago, kept a while so a delete's Undo puts back the
 * same row (its id and dates) rather than a copy.
 */
export class DeletedRows<Row extends { id: number | string }> {
  private rows = new Map<Row['id'], { row: Row; at: number }>()

  keep(row: Row): void {
    const now = Date.now()
    for (const [id, kept] of this.rows) {
      if (now - kept.at > KEPT_MS) this.rows.delete(id)
    }
    this.rows.set(row.id, { row, at: now })
    while (this.rows.size > KEPT) {
      this.rows.delete(this.rows.keys().next().value as Row['id'])
    }
  }

  /** The row deleted moments ago; undefined once it is gone for good. */
  take(id: Row['id']): Row | undefined {
    const kept = this.rows.get(id)
    this.rows.delete(id)
    return kept && Date.now() - kept.at <= KEPT_MS ? kept.row : undefined
  }
}
