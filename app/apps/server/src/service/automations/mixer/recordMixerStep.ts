import { mixerAutomationKey } from './automationKey'
import type { TrackedResult } from '../../mixing/changes/types'
import type { MixerTag } from '../../mixing/mixers/types'
import type { MixValue } from '../../mixing/types'
import { recordRun } from '../runs/recordRun'
import type { MixerAutomation, RunCause } from '../types'

interface MixerStepDone {
  cause: RunCause
  mixer: MixerTag
  before: MixerAutomation[]
  after: MixerAutomation[]
  result: TrackedResult | null
  leftAlone: MixValue[]
  missed: number
}

const bare = ({ target, param, setting }: MixValue) => ({
  target,
  param,
  ...(setting && { setting }),
})

/** Notes what a step did: the automations that began or ended with it, their changes and what a hand kept. A step with nothing to tell is not noted. */
export function recordMixerStep(done: MixerStepDone): void {
  const { before, after, result, leftAlone, missed } = done
  const has = (list: MixerAutomation[], { id }: MixerAutomation) =>
    list.some((one) => one.id === id)
  const began = after.filter((automation) => !has(before, automation))
  const ended = before.filter((automation) => !has(after, automation))
  // What went with a model another took the place of (a WING's) is said by that change.
  const changes = (result?.applied ?? [])
    .filter(({ resetOf, after }) => resetOf === null || after !== null)
    .map(({ change, setting, before, after }) => ({
      ...bare({ ...change, setting }),
      before,
      after,
    }))
  const something = changes.length + leftAlone.length + missed > 0
  const came = began.some(({ trigger }) => trigger.kind !== 'always')
  if (!something && !came) return
  const involved =
    began.length + ended.length > 0 ? [...began, ...ended] : after
  recordRun({
    type: 'mixer',
    automations: involved.map(({ id }) => mixerAutomationKey(id)),
    cause: done.cause,
    result: {
      kind: 'mixer',
      mixer: done.mixer,
      changes,
      leftAlone: leftAlone.map(bare),
      missed,
    },
    ...(changes.length > 0 && result && { changeGroup: result.groupId }),
  })
}
