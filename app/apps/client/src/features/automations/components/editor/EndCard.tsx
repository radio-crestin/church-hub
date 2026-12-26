import { useTranslation } from 'react-i18next'

import { StepCard } from './StepCard'
import { Tile } from './Tile'
import type { Draft } from '../../draft/types'
import type { AtEnd } from '../../types'

const ENDS: AtEnd[] = ['restore', 'leave']

interface EndCardProps {
  draft: Draft
  onChange: (part: Partial<Draft>) => void
}

/** What a mixer automation's settings do once its scene or song ends. */
export function EndCard({ draft, onChange }: EndCardProps) {
  const { t } = useTranslation('automations')
  return (
    <StepCard
      title={t(
        draft.when === 'song'
          ? 'editor.end.songTitle'
          : 'editor.end.sceneTitle',
      )}
      testId="automation-end"
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {ENDS.map((atEnd) => (
          <Tile
            key={atEnd}
            label={t(`editor.end.${atEnd}`)}
            hint={t(`editor.end.${atEnd}Hint`)}
            chosen={draft.atEnd === atEnd}
            onClick={() => onChange({ atEnd })}
            testId={`automation-end-${atEnd}`}
          />
        ))}
      </div>
    </StepCard>
  )
}
