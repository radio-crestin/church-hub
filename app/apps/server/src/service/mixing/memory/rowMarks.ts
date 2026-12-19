const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** ` (user)`, ` (Claude Code)`, ` (Codex; edited by user 2026-10-18)` at the very end, for these names. */
export function authorMark(names: string[]): RegExp {
  return new RegExp(
    `\\s*\\((${names.map(escape).join('|')})(?:; edited by user (\\d{4}-\\d{2}-\\d{2}))?\\)$`,
  )
}

/** ` (replaces the 2026-10-17 usb row, now in History)` / ` (replaces a row now in History)` at the very end. */
export const REPLACES_MARK =
  /\s*\(replaces (?:the \d{4}-\d{2}-\d{2} [^)]*row, now in History|a row now in History)\)$/

/** A whole row pasted as the text: `- 2026-10-18 · usb · `. */
export const ROW_PREFIX = /^- \d{4}-\d{2}-\d{2} · [^·]+ · /

/** A row's line: date, topic and the rest (text and author mark). */
export const ROW_LINE = /^- (\d{4}-\d{2}-\d{2}) · ([^·]+?) · (.*)$/
