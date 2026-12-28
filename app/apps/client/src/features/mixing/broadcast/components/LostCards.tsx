import { Unplug } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MixingNotice } from '../../components/MixingNotice'
import type { BroadcastConfig, BroadcastStatus } from '../types'

interface LostCardsProps {
  config: BroadcastConfig
  status: BroadcastStatus | undefined
}

/** The sound cards of the running mix that give no sound now, and the channels that are silent for it. */
export function LostCards({ config, status }: LostCardsProps) {
  const { t, i18n } = useTranslation('mixing')
  const names = new Intl.ListFormat(i18n.language)
  return (status?.cards ?? []).map((card, index) => {
    const channels = config.channels.filter(
      (_, i) => status?.channels?.[i]?.card === index,
    )
    const [first] = channels
    if (card.state === 'running' || !first) return null
    const name = first.device?.name ?? t('broadcast.theConsole')
    return (
      <MixingNotice
        key={name}
        icon={Unplug}
        tone="warning"
        testId="broadcast-lost-card"
      >
        {t('broadcast.lostCard', {
          name,
          channels: names.format(channels.map((channel) => channel.name)),
          count: channels.length,
        })}
        {first.device && ` ${t('broadcast.otherSocket', { count: 1 })}`}
      </MixingNotice>
    )
  })
}
