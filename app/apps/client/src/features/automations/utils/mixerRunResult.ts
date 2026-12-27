import type { MixTarget } from '~/features/mixing/types'
import { targetLabel } from '~/features/mixing/utils/targetLabel'
import { bold } from './bold'
import { isEffectSetting } from './isEffectSetting'
import type { SentenceContext } from './sentenceContext'
import { settingLabel } from './settingLabel'
import { settingLabels } from './settingLabels'
import { settingValue } from './settingValue'
import { someNames } from './someNames'
import type { RunResult } from '../types'

/** How many volumes and other settings are told one by one. */
const MOST = 3

/** What a run did to the mixer, and what it couldn't: each a short sentence. */
export function mixerRunResult(
  { changes, leftAlone, missed }: Extract<RunResult, { kind: 'mixer' }>,
  context: SentenceContext,
): { did: string[]; notes: string[] } {
  const { mix, t } = context
  const say = (key: string, words: Record<string, unknown>) =>
    t(`automations:did.${key}`, words)
  const name = ({ target }: { target: MixTarget }) =>
    bold(targetLabel(target, mix, t))

  const mutes = changes.filter(({ param }) => param === 'on')
  const muted = mutes.filter(({ after }) => after === false).map(name)
  const opened = mutes.filter(({ after }) => after !== false).map(name)
  const effects = changes
    .filter(({ param }) => isEffectSetting(param))
    .map(name)
  const others = changes.filter(
    ({ param }) => param !== 'on' && !isEffectSetting(param),
  )
  const told = others.length <= MOST + 1 ? others : others.slice(0, MOST)

  const did = [
    ...(muted.length > 0
      ? [say('muted', { names: someNames(muted, context) })]
      : []),
    ...(opened.length > 0
      ? [say('unmuted', { names: someNames(opened, context) })]
      : []),
    ...told.map((one) =>
      say('changed', {
        name: bold(settingLabel(one, context)),
        before: settingValue(one.param, one.before, t),
        after: settingValue(one.param, one.after, t),
      }),
    ),
    ...(effects.length > 0
      ? [say('effects', { names: someNames([...new Set(effects)], context) })]
      : []),
    ...(others.length > told.length
      ? [say('moreChanges', { count: others.length - told.length })]
      : []),
  ]
  const notes = [
    ...(leftAlone.length > 0
      ? [say('leftAlone', { names: settingLabels(leftAlone, context) })]
      : []),
    ...(missed > 0 ? [say('missed', { count: missed })] : []),
  ]
  return {
    did: did.length > 0 || notes.length > 0 ? did : [say('nothing', {})],
    notes,
  }
}
