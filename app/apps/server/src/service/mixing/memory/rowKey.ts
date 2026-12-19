import { stripRowMarks } from './stripRowMarks'

/** What makes two rows "the same finding": their text without the server's marks, case and spacing. */
export function rowKey(text: string, names: string[]): string {
  return stripRowMarks(text, names).text.toLowerCase()
}
