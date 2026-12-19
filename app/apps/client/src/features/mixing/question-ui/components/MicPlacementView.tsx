import { useTranslation } from 'react-i18next'

import { MicPlacementFacts } from './MicPlacementFacts'
import { MicSideView } from './MicSideView'
import { MicTopView } from './MicTopView'
import type { MicPlacementUi } from '../types'

interface MicPlacementViewProps {
  ui: MicPlacementUi
}

/**
 * Where and how to place one mic on one source: drawn from above (distance,
 * angle, offset) and from the side (height, tilt), each with the mic's
 * pickup pattern, then the same in words, where to aim and why.
 */
export function MicPlacementView({ ui }: MicPlacementViewProps) {
  const { t } = useTranslation('questionUi')
  const sourceName = t(`mic.sources.${ui.source}`)

  return (
    <div
      data-testid="question-ui-mic-placement"
      className="flex flex-col gap-3"
    >
      <p className="text-sm font-medium text-fg">{ui.label ?? sourceName}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="flex flex-col gap-1">
          <figcaption className="text-xs text-fg-hint">
            {t('mic.topView')}
          </figcaption>
          <div className="rounded-lg bg-field p-1">
            <MicTopView ui={ui} sourceName={sourceName} />
          </div>
        </figure>
        <figure className="flex flex-col gap-1">
          <figcaption className="text-xs text-fg-hint">
            {t('mic.sideView')}
          </figcaption>
          <div className="rounded-lg bg-field p-1">
            <MicSideView ui={ui} sourceName={sourceName} />
          </div>
        </figure>
      </div>
      <MicPlacementFacts ui={ui} />
      {ui.aimAt && (
        <p className="text-sm text-fg-body">
          <span className="text-fg-hint">{t('mic.aimAt')} </span>
          {ui.aimAt}
        </p>
      )}
      {ui.note && <p className="text-sm text-fg-label">{ui.note}</p>}
    </div>
  )
}
