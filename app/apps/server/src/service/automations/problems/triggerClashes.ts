import type { AutomationTrigger, Schedule } from '../../schedules/types'
import { presentationKey } from '../providers/presentationKey'
import type { AutomationProblem } from '../types'

const same = (a: AutomationTrigger | null, b: AutomationTrigger) =>
  a?.event === b.event && a.sceneName === b.sceneName

/** The other presentations the same moment starts: only one can, the oldest. */
export function triggerClashes(
  schedule: Schedule,
  trigger: AutomationTrigger,
  all: Schedule[],
  off: Set<string>,
): AutomationProblem[] {
  const others = all
    .filter(
      ({ id, automation }) =>
        id !== schedule.id && same(automation.startTrigger, trigger),
    )
    .map(({ id }) => presentationKey('start', id))
    .filter((key) => !off.has(key))
  return others.length > 0 && !off.has(presentationKey('start', schedule.id))
    ? [{ kind: 'clash', with: others, values: [] }]
    : []
}
