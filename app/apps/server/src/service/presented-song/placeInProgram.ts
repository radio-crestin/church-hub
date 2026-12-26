import type { TemporarySongContent } from '../presentation/types'
import { buildScheduleSteps } from '../schedule-automation/buildScheduleSteps'
import { nextItemPreview } from '../schedule-automation/nextItemPreview'
import { getScheduleAutomationState } from '../schedule-automation/scheduleAutomation'
import { flattenScheduleItems } from '../schedules/flattenScheduleItems'
import { getScheduleById } from '../schedules/getSchedules'

/**
 * Where a presented song's slide is in its program now that songs of it
 * changed (a verse more moves every step after it), and what comes next: the
 * next press goes on from there. Nothing for a song shown outside a program.
 */
export function placeInProgram(
  song: TemporarySongContent,
  shown: TemporarySongContent,
): Partial<
  Pick<TemporarySongContent, 'scheduleItemIndex' | 'nextItemPreview'>
> {
  const { scheduleId, scheduleItemIndex } = shown
  if (scheduleId == null || scheduleItemIndex == null) return {}
  const schedule = getScheduleById(scheduleId)
  if (!schedule) return {}

  // A song may be in the program twice: the one nearest to where it was.
  const about =
    scheduleItemIndex + song.currentSlideIndex - shown.currentSlideIndex
  const distance = (at: number) => Math.abs(at - about)
  const steps = buildScheduleSteps(schedule.items)
  const [place] = steps
    .flatMap(({ item, index }, at) =>
      item.songId === song.songId && index === song.currentSlideIndex
        ? [at]
        : [],
    )
    .sort((a, b) => distance(a) - distance(b))
  const step = place === undefined ? undefined : steps[place]
  if (!step) return {}

  const next =
    shown.nextItemPreview &&
    nextItemPreview(flattenScheduleItems(schedule.items), step.item)
  const run = getScheduleAutomationState()
  return {
    // A running program finds its own place at its next step; told another
    // one meanwhile, it would think an operator took over.
    ...(!(run.running && run.scheduleId === scheduleId) && {
      scheduleItemIndex: place,
    }),
    ...(next && { nextItemPreview: { ...shown.nextItemPreview, ...next } }),
  }
}
