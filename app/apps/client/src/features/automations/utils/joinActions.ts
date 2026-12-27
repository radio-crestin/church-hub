import type { TFunction } from 'i18next'

/** Actions in a row within a sentence: "mute A, unmute B, and set C to 0.0 dB". */
export function joinActions(actions: string[], t: TFunction): string {
  if (actions.length < 2) return actions[0] ?? t('automations:say.nothing')
  return t('automations:say.actions', {
    first: actions.slice(0, -1).join(', '),
    last: actions.at(-1),
  })
}
