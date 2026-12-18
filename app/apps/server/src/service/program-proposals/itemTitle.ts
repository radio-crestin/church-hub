import { toPlainText } from '../../utils/toPlainText'
import type { ScheduleItem } from '../schedules/types'

/** What a proposal calls a program's item: its song, passage or slide. */
export function itemTitle(item: ScheduleItem): string {
  return (
    item.song?.title ??
    item.childSchedule?.title ??
    item.biblePassageReference ??
    item.verseteTineriEntries[0]?.reference ??
    item.obsSceneName ??
    firstLine(item.slideContent) ??
    item.itemType
  )
}

function firstLine(content: string | null): string | null {
  if (!content) return null
  return toPlainText(content).split('\n')[0]?.trim() || null
}
