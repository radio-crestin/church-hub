import type { PlaybookDetail, PlaybookSummary } from './types'

/** A playbook without its markdown and parsed steps. */
export function toPlaybookSummary(detail: PlaybookDetail): PlaybookSummary {
  const { markdown: _markdown, playbook: _playbook, ...summary } = detail
  return summary
}
