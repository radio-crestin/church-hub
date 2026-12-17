import { ROW_INTROS } from './memoryText'
import type { RowSection } from './types'

/** A row section's lines as a person saved them, without blanks and the section's intro. */
export function sectionLines(body: string, section: RowSection): string[] {
  const intro = ROW_INTROS[section].slice(0, 30)
  return body
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '' && !line.startsWith(intro))
}
