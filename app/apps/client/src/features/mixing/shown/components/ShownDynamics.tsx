import { useTranslation } from 'react-i18next'

import { BeforeAfterText } from './BeforeAfterText'
import { BeforeLegend } from './BeforeLegend'
import { ReductionBar } from './ReductionBar'
import { TransferCurve } from '../../components/detail/TransferCurve'
import type { DynamicsValues } from '../../question-ui/types'
import { formatParamNumber } from '../../utils/formatParamNumber'
import { dynamicsCurveOf } from '../utils/dynamicsCurveOf'

interface ShownDynamicsProps {
  device: 'compressor' | 'gate'
  values: DynamicsValues
  before?: DynamicsValues
}

/** A compressor's or gate's transfer curve as a picture, the old one dashed behind, its gain reduction in red, and its settings before → after. */
export function ShownDynamics({ device, values, before }: ShownDynamicsProps) {
  const { t } = useTranslation('mixing')
  const curve = dynamicsCurveOf(device, values)
  const beforeCurve = before && dynamicsCurveOf(device, before)
  const isGate = device === 'gate'
  const db = (value: number) => formatParamNumber(value, 'dB')
  const rows: { name: string; after: string; before?: string }[] = isGate
    ? [
        {
          name: t('param.gate.thr'),
          after: db(values.threshold),
          before: before && db(before.threshold),
        },
        {
          name: t('param.gate.range'),
          after: db(values.range),
          before: before && db(before.range),
        },
        {
          name: t('param.dyn.mode'),
          after: t(`detail.choice.${values.mode}`, values.mode),
          before: before && t(`detail.choice.${before.mode}`, before.mode),
        },
      ]
    : [
        {
          name: t('param.dyn.thr'),
          after: db(values.threshold),
          before: before && db(before.threshold),
        },
        {
          name: t('param.dyn.ratio'),
          after: t('shown.ratio', { ratio: values.ratio }),
          before: before && t('shown.ratio', { ratio: before.ratio }),
        },
        {
          name: t('param.dyn.knee'),
          after: String(values.knee),
          before: before && String(before.knee),
        },
      ]
  return (
    <div className="flex flex-col gap-2" data-testid="shown-dynamics">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex gap-1.5">
          <TransferCurve
            output={curve}
            before={beforeCurve}
            floor={isGate ? -80 : -60}
            threshold={values.threshold}
            beforeThreshold={before?.threshold}
            label={t(isGate ? 'detail.gate.curve' : 'detail.dyn.curve')}
            testId="shown-dynamics-curve"
          />
          {!isGate && (
            <ReductionBar
              db={-curve(0)}
              before={beforeCurve && -beforeCurve(0)}
            />
          )}
        </div>
        <dl className="grid grid-cols-[auto_auto] content-start gap-x-3 gap-y-1 text-xs">
          {rows.map((row) => (
            <div key={row.name} className="contents">
              <dt className="text-fg-label">{row.name}</dt>
              <dd className="tabular-nums text-fg">
                <BeforeAfterText after={row.after} before={row.before} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {before && <BeforeLegend />}
    </div>
  )
}
