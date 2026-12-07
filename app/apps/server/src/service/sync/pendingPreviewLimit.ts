/** Pending changes listed when the caller asks for no particular number. */
export const PENDING_PREVIEW_DEFAULT = 20

/** The most pending changes one request lists, whatever it asks for. */
export const PENDING_PREVIEW_MAX = 100

/** The `limit` query parameter of GET /api/sync/pending, kept in range. */
export function pendingPreviewLimit(raw: string | null): number {
  const asked = Number.parseInt(raw ?? '', 10)
  if (!Number.isFinite(asked) || asked < 1) return PENDING_PREVIEW_DEFAULT
  return Math.min(asked, PENDING_PREVIEW_MAX)
}
