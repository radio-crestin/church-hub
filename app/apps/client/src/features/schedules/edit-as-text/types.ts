import type { ReplaceScheduleItemsInput } from '../types'

export type ItemToSave = ReplaceScheduleItemsInput['items'][number]

/** A line that can't be saved as its code says: put right, or left blank. */
export interface TextProblem {
  lineNumber: number
  content: string
  /** Its message, in `editAsText.errors`. */
  error:
    | 'noBibleTranslation'
    | 'invalidBibleReference'
    | 'invalidVtFormat'
    | 'versesNotFound'
    | 'itemNotFound'
}

/** What a line that becomes a blank screen looks like instead, and that line. */
export interface Lookalike {
  kind: 'verse' | 'song'
  line: string
}
