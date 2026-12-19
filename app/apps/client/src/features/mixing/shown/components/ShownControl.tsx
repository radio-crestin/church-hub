import { useTranslation } from 'react-i18next'

import { ShownDynamics } from './ShownDynamics'
import { ShownEq } from './ShownEq'
import { ShownFrame } from './ShownFrame'
import { ShownGeq } from './ShownGeq'
import { ShownKnobs } from './ShownKnobs'
import { ShownRingout } from './ShownRingout'
import { ShownStrip } from './ShownStrip'
import type { ControlUi } from '../../question-ui/types'
import { eqBandText } from '../../question-ui/utils/eqBandText'
import { eqBandToConsole } from '../../question-ui/utils/eqBandToConsole'
import { paramLabel } from '../../utils/paramLabel'
import { knobScale } from '../utils/knobScale'

interface ShownControlProps {
  ui: ControlUi
}

/** One of the mixer's controls an agent shows, drawn from its values as a picture. */
export function ShownControl({ ui }: ShownControlProps) {
  const { t } = useTranslation('mixing')
  const label = ui.type === 'strip' ? ui.name : ui.label
  const kind = t(
    `shown.kinds.${ui.type === 'dynamics' && ui.device === 'gate' ? 'gate' : ui.type}`,
  )
  return (
    <ShownFrame label={label} kind={kind} testId={`question-ui-${ui.type}`}>
      <ShownControlBody ui={ui} />
    </ShownFrame>
  )
}

function ShownControlBody({ ui }: ShownControlProps) {
  const { t, i18n } = useTranslation('questionUi')
  switch (ui.type) {
    case 'eq-curve': {
      const texts = ui.bands.map((band) => eqBandText(band, t, i18n.language))
      return (
        <>
          <ShownEq
            bands={ui.bands.map(eqBandToConsole)}
            before={ui.before?.map(eqBandToConsole)}
            spectrum={ui.spectrum}
            label={t('eq.aria', { bands: texts.join(', ') })}
          />
          <ul className="flex flex-col gap-0.5 text-xs text-fg-body tabular-nums">
            {texts.map((text, index) => (
              <li key={`${text}-${index}`}>{text}</li>
            ))}
          </ul>
        </>
      )
    }
    case 'knob':
      return (
        <ShownKnobs
          knobs={ui.knobs.map((knob, index) => ({
            name:
              knob.label ??
              (knob.param ? paramLabel(knob.param, t) : String(index + 1)),
            value: knob.value,
            before: knob.before,
            scale: knobScale(knob),
            unit: knob.unit ?? null,
          }))}
        />
      )
    case 'dynamics':
      return <ShownDynamics device={ui.device} values={ui} before={ui.before} />
    case 'strip':
      return <ShownStrip values={ui} before={ui.before} />
    case 'geq':
      return <ShownGeq bands={ui.bands} before={ui.before} />
    case 'ringout':
      return <ShownRingout ui={ui} />
  }
}
