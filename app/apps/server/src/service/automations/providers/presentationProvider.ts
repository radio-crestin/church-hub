import { keyId } from './keyId'
import { type PresentationAutomation, presentationKey } from './presentationKey'
import { switchHere } from './switchHere'
import { haltAutoplay } from '../../schedule-automation'
import { getScheduleById, getSchedules } from '../../schedules/getSchedules'
import type { AutomationTrigger, Schedule } from '../../schedules/types'
import { readSwitchedOff } from '../gate/switchedOff'
import type {
  AutomationDraft,
  AutomationProvider,
  AutomationWhat,
} from '../list/types'
import { knownScenes } from '../problems/knownScenes'
import { lostScenes } from '../problems/lostScenes'
import { triggerClashes } from '../problems/triggerClashes'
import type { AutomationProblem } from '../types'

interface Context {
  all: Schedule[]
  off: Set<string>
  scenes: Set<string>
}

const lostScene = (trigger: AutomationTrigger, { scenes }: Context) =>
  trigger.sceneName ? lostScenes([trigger.sceneName], scenes) : []

/** Everything one presentation does by itself. */
function draftsOf(schedule: Schedule, context: Context): AutomationDraft[] {
  const { id, title, automation } = schedule
  const own = { scheduleId: id, title }
  const draft = (
    part: PresentationAutomation,
    what: AutomationWhat,
    problems: AutomationProblem[] = [],
  ): AutomationDraft => {
    const key = presentationKey(part, id)
    return { key, what, enabled: !context.off.has(key), problems }
  }
  const { startTrigger, stopTrigger, startOnDays, startOnAppStart } = automation
  return [
    ...(startOnDays
      ? [
          draft('days', {
            kind: 'presentationDays',
            ...own,
            startOn: startOnDays,
          }),
        ]
      : []),
    ...(startOnAppStart
      ? [draft('appStart', { kind: 'presentationAppStart', ...own })]
      : []),
    ...(startTrigger
      ? [
          draft(
            'start',
            { kind: 'presentationStart', ...own, trigger: startTrigger },
            [
              ...lostScene(startTrigger, context),
              ...triggerClashes(
                schedule,
                startTrigger,
                context.all,
                context.off,
              ),
            ],
          ),
        ]
      : []),
    ...(stopTrigger
      ? [
          draft(
            'stop',
            { kind: 'presentationStop', ...own, trigger: stopTrigger },
            lostScene(stopTrigger, context),
          ),
        ]
      : []),
    ...(automation.autoplaySeconds
      ? [
          draft('autoplay', {
            kind: 'presentationAutoplay',
            ...own,
            seconds: automation.autoplaySeconds,
            loop: automation.loop,
          }),
        ]
      : []),
  ]
}

/** What the Automations page's editor sets on a presentation. */
const LATER: PresentationAutomation[] = ['start', 'stop', 'appStart', 'days']

/** What the presentations do by themselves: kept with each one, church-wide; switched on or off on this computer. */
export const presentationProvider: AutomationProvider = {
  kind: 'presentation',
  type: 'presentations',
  view: ['programs.view'],
  change: 'programs.edit',
  list: async () => {
    const all = getSchedules()
    const scenes = await knownScenes()
    const context = { all, off: readSwitchedOff(), scenes }
    return all.flatMap((schedule) => draftsOf(schedule, context))
  },
  mayComeLater: (key) => {
    const [part, id] = keyId(key).split(':')
    return (
      LATER.some((one) => one === part) && getScheduleById(Number(id)) !== null
    )
  },
  setEnabled: (key, enabled) => {
    switchHere(key, enabled)
    const [part, id] = keyId(key).split(':')
    if (part === 'autoplay' && !enabled) haltAutoplay(Number(id))
  },
}
