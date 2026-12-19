import { useTranslation } from 'react-i18next'

import { DeskStrip } from './DeskStrip'
import { InsertDots } from './InsertDots'
import type { Bus } from '../types'

interface BusStripProps {
  bus: Bus
  /** Its kind under its name: "Group", "Effects" or "Master". */
  kind: 'group' | 'fx' | 'master'
  meterId: string
  selected: boolean
  soloed: boolean
  disabled: boolean
  /** Solo needs the mix running. */
  canSolo: boolean
  onSelect: () => void
  onFader: (db: number, end: boolean) => void
  onSolo: () => void
  testId: string
}

/** A group, an effects bus or the Master of the broadcast mix: its stereo meter, fader and solo. */
export function BusStrip({
  bus,
  kind,
  meterId,
  selected,
  soloed,
  disabled,
  canSolo,
  onSelect,
  onFader,
  onSolo,
  testId,
}: BusStripProps) {
  const { t } = useTranslation('mixing')
  return (
    <DeskStrip
      name={bus.name}
      detail={t(`broadcast.strip.kind.${kind}`)}
      selected={selected}
      onSelect={onSelect}
      meterId={meterId}
      stereo
      faderDb={bus.faderDb}
      onFader={onFader}
      soloed={soloed}
      onSolo={onSolo}
      disabled={disabled}
      canSolo={canSolo}
      testId={testId}
    >
      <InsertDots inserts={bus.inserts} />
    </DeskStrip>
  )
}
