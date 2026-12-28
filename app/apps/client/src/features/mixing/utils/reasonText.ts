import type { TFunction } from 'i18next'

import { formatClock } from './formatClock'

/**
 * Why a change was made, as the operator reads it: a restore names its
 * snapshot, a console snapshot loaded its slot and name, a switch its
 * configuration, one saved, renamed or deleted itself, a mixer switched on, off or removed itself, a return to a moment its time, changes found on the console
 * while nobody watched and an import from AI Mixing say so; anything else (a song, a scene) as it is.
 */
export function reasonText(
  reason: string | null,
  t: TFunction,
  language: string,
): string | null {
  if (reason === null) return null
  if (reason === 'while_away') return t('mixing:changes.reason.whileAway')
  if (reason === 'import:ai-mixing') return t('mixing:changes.reason.aiMixing')
  if (reason.startsWith('restore:')) {
    const name = reason.slice('restore:'.length)
    return name
      ? t('mixing:changes.reason.restore', { name })
      : t('mixing:changes.reason.restoreUnnamed')
  }
  if (reason.startsWith('console-snapshot:')) {
    const [slot, ...name] = reason.slice('console-snapshot:'.length).split(':')
    return t('mixing:routingFx.snapshots.reason', {
      slot,
      name: name.join(':'),
    })
  }
  if (reason.startsWith('configuration:')) {
    return t('mixing:changes.reason.configuration', {
      name: reason.slice('configuration:'.length),
    })
  }
  const mixer = /^mixer-(on|off|removed):(.*)$/.exec(reason)
  if (mixer) {
    const [, what, name] = mixer
    return t(`mixing:changes.reason.mixer.${what}`, {
      name: name || t('mixing:mixers.virtual'),
    })
  }
  const saved = /^configuration-(saved|renamed|deleted):(.*)$/.exec(reason)
  if (saved) {
    const [, what, name] = saved
    return t(`mixing:changes.reason.saved.${what}`, { name })
  }
  if (reason.startsWith('moment:')) {
    const at = Number(reason.slice('moment:'.length))
    return t('mixing:changes.reason.moment', {
      time: Number.isFinite(at) ? formatClock(at, language) : '',
    })
  }
  return reason
}
