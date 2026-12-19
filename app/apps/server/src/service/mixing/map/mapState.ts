import type { StoredHighlight } from './types'

/** How long a highlight stays when nobody clears it. */
export const HIGHLIGHT_TTL_MS = 10 * 60_000

/** The current highlight; it lives in memory only (a restart clears it). */
export const mapState: { current: StoredHighlight | null } = { current: null }
