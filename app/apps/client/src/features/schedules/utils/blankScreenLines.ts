import { noteLines } from './noteLines'
import { readsAsBlank } from './parseScheduleText'
import { blankScreenText } from '../notes/utils/blankScreenText'

/**
 * A blank screen as "Edit as text" writes it: its text alone, with its code
 * where the text would read as something else ("Ioan 3:16 [V]"), and as notes
 * under a bare code where it can't stand on a line of its own ("// Ana").
 */
export function blankScreenLines(text: string | null, code: string): string[] {
  const bare = `[${code}]`
  const { title, rest } = blankScreenText(text)
  const line = [title.trim(), `${title.trim()} ${bare}`].find(
    (candidate) => title && readsAsBlank(candidate, title.trim()),
  )
  return line ? [line, ...noteLines(rest)] : [bare, ...noteLines(text)]
}
