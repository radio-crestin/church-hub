import { authorMark, ROW_LINE } from './rowMarks'

export interface ParsedRow {
  date: string
  topic: string
  text: string
  /** The name in its author mark ("user", an agent's), when it has one. */
  by?: string
  editedOn?: string
}

/** A row's line as a person wrote or kept it: "- YYYY-MM-DD · topic · text (author)"; null when it isn't one. */
export function parseRowLine(line: string, names: string[]): ParsedRow | null {
  const row = ROW_LINE.exec(line.trim())
  if (!row?.[1] || !row[2] || row[3] === undefined) return null
  const mark = authorMark(names).exec(row[3])
  return {
    date: row[1],
    topic: row[2],
    text: mark ? row[3].slice(0, mark.index) : row[3],
    ...(mark?.[1] && { by: mark[1] }),
    ...(mark?.[2] && { editedOn: mark[2] }),
  }
}
