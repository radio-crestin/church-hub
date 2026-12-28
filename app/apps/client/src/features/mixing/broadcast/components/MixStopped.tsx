import { useTranslation } from 'react-i18next'

import { useMixers } from '../../mixers/hooks/useMixers'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import type { BroadcastSaved, BroadcastStatus } from '../types'
import { ownInputs } from '../utils/ownInputs'
import { stoppedText } from '../utils/stoppedText'

interface MixStoppedProps {
  saved: BroadcastSaved
  status: BroadcastStatus
  mixerId: string
}

/** Why the desk's mixer makes no sound now: it is only starting, what it waits for, which other mixer plays, or that it is off. */
export function MixStopped({ saved, status, mixerId }: MixStoppedProps) {
  const { t, i18n } = useTranslation('mixing')
  const { data: mixers = [] } = useMixers()
  const other = mixers.find((m) => m.virtual?.enabled && m.id !== mixerId)
  // Gone while it played, or not there when the app started.
  const isWaiting =
    !status.starting && (!status.problem || status.problem === 'streamLost')
  const lost = isWaiting ? ownInputs(saved) : []
  const names = new Intl.ListFormat(i18n.language)
  // Of the status alone: the setup, read apart, may be a moment older or newer.
  const text = status.enabled
    ? lost.length > 0
      ? `${t('broadcast.inputLost', { name: names.format(lost.map(({ name }) => name)), count: lost.length })} ${t('broadcast.otherSocket', { count: lost.length })}`
      : stoppedText(status, t)
    : other
      ? t('virtual.desk.otherPlays', { name: mixerName(other, t) })
      : t('virtual.desk.off')
  return (
    <p
      className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-fg-label"
      data-testid="broadcast-stopped"
    >
      {text}
    </p>
  )
}
