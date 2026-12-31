import { blankScreenLines } from '../../utils/blankScreenLines'
import { readsAsBlank } from '../../utils/parseScheduleText'

/** A line made a blank screen on purpose: with its code, so it isn't asked about. */
export function asBlankScreenLines(content: string, code: string): string[] {
  const line = `${content} [${code}]`.trim()
  return readsAsBlank(line, content) ? [line] : blankScreenLines(content, code)
}
