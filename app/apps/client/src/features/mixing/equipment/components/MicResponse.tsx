import { useTranslation } from 'react-i18next'

import { ResponseChart } from './ResponseChart'
import type { MicReport } from '../types'
import { dbText } from '../utils/dbText'
import { hzText } from '../utils/hzText'

/** A mic's response curve with what stands out in it: where it rolls off and its presence peak. */
export function MicResponse({ report }: { report: MicReport }) {
  const { t } = useTranslation('mixing')
  const response = report.response
  if (!response)
    return (
      <p
        className="rounded-lg bg-field px-3 py-6 text-sm text-fg-hint"
        data-testid="mixing-equipment-no-curve"
      >
        {t('equipment.chart.none')}
      </p>
    )
  const facts = [
    response.lowCutHz !== undefined &&
      t('equipment.chart.lowCut', { hz: hzText(response.lowCutHz) }),
    response.highCutHz !== undefined &&
      t('equipment.chart.highCut', { hz: hzText(response.highCutHz) }),
    response.presencePeak &&
      t('equipment.chart.presence', {
        db: dbText(response.presencePeak.db),
        hz: hzText(response.presencePeak.hz),
      }),
  ].filter(Boolean)
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ResponseChart
        points={response.points}
        label={t('equipment.chart.label', {
          name: report.name,
          facts: facts.join(', '),
        })}
      />
      {facts.length > 0 && (
        <p className="text-xs text-fg-label">{facts.join(' · ')}</p>
      )}
    </div>
  )
}
