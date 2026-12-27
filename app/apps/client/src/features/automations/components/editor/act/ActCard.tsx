import {
  CirclePlay,
  CircleStop,
  Clapperboard,
  type LucideIcon,
  SlidersHorizontal,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PresentationPicker } from './PresentationPicker'
import type { Act, Draft } from '../../../draft/types'
import { MixerValues } from '../mixer/MixerValues'
import { StepCard } from '../StepCard'
import { Tile } from '../Tile'
import { ScenePicker } from '../when/ScenePicker'

const ICONS: Record<Act, LucideIcon> = {
  mixer: SlidersHorizontal,
  presentation: CirclePlay,
  presentationStop: CircleStop,
  scene: Clapperboard,
}

interface ActCardProps {
  draft: Draft
  /** What can be done at the moment chosen, by this person. */
  acts: Act[]
  onChange: (part: Partial<Draft>) => void
}

/** "Do this": what happens, asked only when the moment leaves a choice, and its details. */
export function ActCard({ draft, acts, onChange }: ActCardProps) {
  const { t } = useTranslation('automations')
  const { act } = draft
  return (
    <StepCard title={t('editor.do.title')} testId="automation-do">
      {draft.when === null && (
        <p className="text-sm text-fg-hint">{t('editor.do.first')}</p>
      )}
      {acts.length > 1 && (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {acts.map((one) => (
            <Tile
              key={one}
              icon={ICONS[one]}
              label={t(`editor.do.${one}`)}
              hint={t(`editor.do.${one}Hint`)}
              chosen={act === one}
              onClick={() => onChange({ act: one })}
              testId={`automation-do-${one}`}
            />
          ))}
        </div>
      )}
      {act === 'mixer' && <MixerValues draft={draft} onChange={onChange} />}
      {(act === 'presentation' || act === 'presentationStop') && (
        <PresentationPicker
          chosen={draft.presentation}
          onChange={(presentation) => onChange({ presentation })}
        />
      )}
      {act === 'scene' && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-fg-label">{t('editor.do.whichScene')}</p>
          <ScenePicker
            several={false}
            chosen={draft.scene ? [draft.scene] : []}
            onChange={([scene]) => onChange({ scene: scene ?? null })}
          />
        </div>
      )}
    </StepCard>
  )
}
