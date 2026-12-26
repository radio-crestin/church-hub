import { useTranslation } from 'react-i18next'

import { useMixers } from '../../mixers/hooks/useMixers'
import { mixerName } from '../../mixers/virtual/utils/mixerName'
import type { BroadcastSaved, BroadcastStatus } from '../types'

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
  const text = saved?.live.enabled
    ? (status?.problem ?? t('broadcast.place.stopped'))
    : other
      ? t('virtual.desk.otherPlays', { name: mixerName(other, t) })
      : mixerId === 'virtual'
        ? t('broadcast.place.disabled')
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
