import { getScheduleById, upsertSchedule } from '~/features/schedules/service'
import type { ScheduleAutomationSettings } from '~/features/schedules/types'
import type { AutomationWhat } from '../types'

/** The kinds the short forms save on a presentation. */
export type PresentationWhat = Extract<
  AutomationWhat,
  {
    kind:
      | 'presentationStart'
      | 'presentationStop'
      | 'presentationAppStart'
      | 'presentationDays'
  }
>

function settingsOf(
  what: PresentationWhat,
): Partial<ScheduleAutomationSettings> {
  switch (what.kind) {
    case 'presentationStart':
      return { startTrigger: what.trigger }
    case 'presentationStop':
      return { stopTrigger: what.trigger }
    case 'presentationAppStart':
      return { startOnAppStart: true }
    case 'presentationDays':
      return { startOnDays: what.startOn }
  }
}

/** Saves when a presentation starts or stops by itself, where its own Automation panel keeps it. */
export async function savePresentationAutomation(what: PresentationWhat) {
  const schedule = await getScheduleById(what.scheduleId)
  if (!schedule) throw new Error(`No presentation ${what.scheduleId}`)
  const { id, title, description } = schedule
  const saved = await upsertSchedule({
    id,
    title,
    description,
    automation: settingsOf(what),
  })
  if (!saved.success) throw new Error(saved.error)
}
