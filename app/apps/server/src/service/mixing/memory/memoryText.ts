import type { RowSection } from './types'

/** The row sections' headings, in their order. */
export const ROW_HEADINGS: Record<RowSection, string> = {
  pinned: 'Pinned',
  observations: 'Observations',
  history: 'History',
}

export const ROW_SECTIONS = Object.keys(ROW_HEADINGS) as RowSection[]

/** What each row section says under its heading. */
export const ROW_INTROS: Record<RowSection, string> = {
  pinned: 'Rows the user marked as important: read these first.',
  observations:
    'Dated rows, oldest first. When a row stops being true it moves to History verbatim and the row replacing it says so.',
  history:
    'Rows that stopped being true, moved here verbatim from Observations.',
}

export const GENERATED_MARK =
  '<!-- From the saved data, rebuilt on every change. Edit the data, or edit these lines to keep your own text. -->'
export const NOTES_MARK = '<!-- Your notes below: kept as written. -->'
export const EDITED_MARK =
  /^<!-- Edited by the user on (\d{4}-\d{2}-\d{2}): kept as written(; the data has changed since)?\. Data ([0-9a-f]{8}) -->$/

export const NOTHING_YET = '_Nothing yet._'

/** What an agent's row's mark says when it has no name. */
export const UNNAMED_AGENT = 'agent'
