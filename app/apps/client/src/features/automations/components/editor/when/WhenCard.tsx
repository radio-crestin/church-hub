import {
  CalendarClock,
  Clapperboard,
  FileMusic,
  type LucideIcon,
  MonitorPlay,
  Power,
  Radio,
  SlidersHorizontal,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { WhenDetail } from './WhenDetail'
import type { Draft, When } from '../../../draft/types'
import { StepCard } from '../StepCard'
import { Tile } from '../Tile'

const ICONS: Record<When, LucideIcon> = {
  scene: Clapperboard,
  song: FileMusic,
  always: SlidersHorizontal,
  content: MonitorPlay,
  stream: Radio,
  time: CalendarClock,
  start: Power,
}

interface WhenCardProps {
  draft: Draft
  /** The moments something can be done at, for this person. */
  whens: When[]
  onChange: (part: Partial<Draft>) => void
}

/** "When this happens": what sets the automation off. On a phone the chosen one stands alone; a press on it shows the others again. */
export function WhenCard({ draft, whens, onChange }: WhenCardProps) {
  const { t } = useTranslation('automations')
  return (
    <StepCard title={t('editor.when.title')} testId="automation-when">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {whens.map((when) => (
          <Tile
            key={when}
            icon={ICONS[when]}
            label={t(`editor.when.${when}`)}
            hint={t(`editor.when.${when}Hint`)}
            chosen={draft.when === when}
            onClick={() =>
              onChange({ when: draft.when === when ? null : when })
            }
            className={
              draft.when !== null && draft.when !== when ? 'max-md:hidden' : ''
            }
            testId={`automation-when-${when}`}
          />
        ))}
      </div>
      <WhenDetail draft={draft} onChange={onChange} />
    </StepCard>
  )
}
