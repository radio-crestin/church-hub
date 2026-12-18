/** A date, and maybe a time, in a file's name: "2026-10-18", "20261018", "2026-10-18_1530", "2026_10_18 15-30-12". */
const STAMP =
  /(?<!\d)((?:19|20)\d{2})([-_.]?)(\d{2})\2(\d{2})(?:[ _T.-]?(\d{2})[-:._h]?(\d{2})(?:[-:._]?(\d{2}))?)?(?!\d)/

export interface DateStamp {
  at: number
  /** "2026-10-18_1530" */
  id: string
  /** "2026-10-18 15:30" */
  label: string
  /** Where it is in the name. */
  index: number
  length: number
}

/** The date stamp in a name, read as written (no time zone). A time that can't be one is left out. */
export function dateStampOf(base: string): DateStamp | undefined {
  const m = STAMP.exec(base)
  if (!m) return undefined
  const [text, y, sep = '', mo, d, h, mi, s] = m as unknown as string[]
  const time =
    h !== undefined &&
    +h < 24 &&
    +(mi as string) < 60 &&
    (s === undefined || +s < 60)
  const at = Date.UTC(
    +(y as string),
    +(mo as string) - 1,
    +(d as string),
    time ? +(h as string) : 0,
    time ? +(mi as string) : 0,
    time && s ? +s : 0,
  )
  const date = new Date(at)
  if (
    date.getUTCMonth() !== +(mo as string) - 1 ||
    date.getUTCDate() !== +(d as string)
  ) {
    return undefined
  }
  return {
    at,
    id: `${y}-${mo}-${d}${time ? `_${h}${mi}` : ''}`,
    label: `${y}-${mo}-${d}${time ? ` ${h}:${mi}` : ''}`,
    index: m.index,
    length: time ? (text as string).length : 8 + 2 * sep.length,
  }
}
