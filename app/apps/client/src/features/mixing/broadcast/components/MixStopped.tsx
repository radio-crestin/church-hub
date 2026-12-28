import { useTranslation } from 'react-i18next'

import { useMixers } from '../../mixers/hooks/useMixers'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import type { BroadcastSaved, BroadcastStatus } from '../types'
import { onlyInput } from '../utils/onlyInput'
import { stoppedText } from '../utils/stoppedText'

interface MixStoppedProps {
  saved: BroadcastSaved | undefined
  status: BroadcastStatus | undefined
  mixerId: string
}

/** Why the desk's mixer makes no sound now: what it waits for, which other mixer plays, or that it is off. */
export function MixStopped({ saved, status, mixerId }: MixStoppedProps) {
  const { t } = useTranslation('mixing')
  const { data: mixers = [] } = useMixers()
  const other = mixers.find((m) => m.virtual?.enabled && m.id !== mixerId)
  // Gone while it played, or not there when the app started.
  const isWaiting = !status?.problem || status.problem === 'streamLost'
  const lost = isWaiting ? onlyInput(saved) : null
  const text = saved?.live.enabled
    ? lost
      ? `${t('broadcast.inputLost', { name: lost.name })} ${t('broadcast.otherSocket')}`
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
