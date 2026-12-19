import { useTranslation } from 'react-i18next'

import { ShownDynamics } from './ShownDynamics'
import { ShownEq } from './ShownEq'
import { ShownFrame } from './ShownFrame'
import { ShownGeq } from './ShownGeq'
import { ShownKnobs } from './ShownKnobs'
import { ShownStrip } from './ShownStrip'
import { useTargetParams } from '../../hooks/useTargetParams'
import type { MixParamInfo, MixState } from '../../types'
import { eqBands } from '../../utils/eqBands'
import { geqBandName } from '../../utils/geqBandName'
import { paramLabel } from '../../utils/paramLabel'
import { scaleFor } from '../../utils/valueScale'
import type { PictureSpec } from '../types'
import { dynamicsValuesOf } from '../utils/dynamicsValuesOf'
import { stripValuesAt } from '../utils/stripValuesAt'
import { valuesAt } from '../utils/valuesAt'

interface ChangePictureProps {
  spec: PictureSpec
  mix: MixState | undefined
}

const KIND_KEYS = {
  eq: 'eq-curve',
  dynamics: 'dynamics',
  gate: 'gate',
  geq: 'geq',
  strip: 'strip',
  knob: 'knob',
} as const

/**
 * A change's, a difference's or a proposal's control, drawn before → after:
 * the rest of its block as the console has it now. Loaded and read only
 * when its row is opened.
 */
export default function ChangePicture({ spec, mix }: ChangePictureProps) {
  const { t } = useTranslation('mixing')
  const kind = t(`shown.kinds.${KIND_KEYS[spec.section]}`)
  return (
    <ShownFrame kind={kind} testId="mixing-change-picture">
      {spec.section === 'strip' ? (
        <StripPicture spec={spec} mix={mix} />
      ) : (
        <BlockPicture spec={spec} />
      )}
    </ShownFrame>
  )
}

function StripPicture({ spec, mix }: ChangePictureProps) {
  const { t } = useTranslation('mixing')
  const after = mix && stripValuesAt(mix, spec.target, spec.values, 'after')
  const before = mix && stripValuesAt(mix, spec.target, spec.values, 'before')
  if (!after || !before) {
    return <p className="text-xs text-fg-hint">{t('shown.unavailable')}</p>
  }
  return <ShownStrip values={after} before={before} />
}

/** A section read from the console: its EQ, compressor, gate, graphic EQ or knobs. */
function BlockPicture({ spec }: { spec: PictureSpec }) {
  const { t } = useTranslation('mixing')
  const params = useTargetParams(spec.target)
  if (params.isLoading) {
    return <p className="h-28 text-xs text-fg-hint">{t('shown.loading')}</p>
  }
  if (!params.data) {
    return <p className="text-xs text-fg-hint">{t('shown.unavailable')}</p>
  }
  const before = valuesAt(params.data, spec.values, 'before')
  const after = valuesAt(params.data, spec.values, 'after')
  return <SectionPicture spec={spec} before={before} after={after} />
}

function SectionPicture({
  spec,
  before,
  after,
}: {
  spec: PictureSpec
  before: MixParamInfo[]
  after: MixParamInfo[]
}) {
  const { t } = useTranslation('mixing')
  switch (spec.section) {
    case 'eq':
      return (
        <ShownEq
          bands={eqBands(after)}
          before={eqBands(before)}
          label={t('shown.kinds.eq-curve')}
        />
      )
    case 'dynamics':
    case 'gate': {
      const device = spec.section === 'gate' ? 'gate' : 'compressor'
      return (
        <ShownDynamics
          device={device}
          values={dynamicsValuesOf(after, device)}
          before={dynamicsValuesOf(before, device)}
        />
      )
    }
    case 'geq': {
      const geq = (params: MixParamInfo[]) =>
        params.filter((info) => info.param.startsWith('geq/'))
      const bands = geq(after)
      return (
        <ShownGeq
          bands={bands.map((info) => Number(info.value ?? 0))}
          before={geq(before).map((info) => Number(info.value ?? 0))}
          names={bands.map((info) => geqBandName(info.param))}
        />
      )
    }
    default:
      return (
        <ShownKnobs
          knobs={spec.values.flatMap((value) => {
            const info = after.find((p) => p.param === value.param)
            const was = before.find((p) => p.param === value.param)?.value
            if (!info || typeof info.value !== 'number') return []
            return [
              {
                name: paramLabel(value.param, t),
                value: info.value,
                before: typeof was === 'number' ? was : undefined,
                scale: scaleFor(info.type),
                unit: info.unit,
              },
            ]
          })}
        />
      )
  }
}
