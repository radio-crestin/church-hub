import { useTranslation } from 'react-i18next'

import type { MicProfileDetail, MicReport } from '../types'

interface MicSourcesProps {
  report: MicReport
  profile: MicProfileDetail | undefined
}

/** Where a mic's values come from: the curve's datasheet or measurement, the profile's sources, its calibration. */
export function MicSources({ report, profile }: MicSourcesProps) {
  const { t } = useTranslation('mixing')
  const calibration = profile?.calibration
  const sources = profile?.specSources ?? []
  return (
    <section
      className="flex flex-col gap-1.5 text-xs"
      data-testid="mixing-equipment-sources"
    >
      <h3 className="text-sm font-medium text-fg">
        {t('equipment.sources.title')}
      </h3>
      {report.response && (
        <p className="break-words text-fg-label">
          {t('equipment.sources.curve', { source: report.response.source })}
          {report.response.note && (
            // The library's own note, in English as its datasheets are.
            <span className="text-fg-hint" lang="en">
              {' '}
              · {report.response.note}
            </span>
          )}
        </p>
      )}
      {sources.map((source) => (
        <p key={source} className="break-words text-fg-label">
          {t('equipment.sources.datasheet', { source })}
        </p>
      ))}
      {calibration && (
        <p
          className="break-words text-fg-label"
          data-testid="mixing-equipment-calibration"
        >
          {t('equipment.sources.calibration', {
            file: calibration.sourceFile,
            type: t(`equipment.calibrationTypes.${calibration.type}`),
            points: calibration.points,
          })}
          {calibration.serial &&
            ` · ${t('equipment.sources.serial', { serial: calibration.serial })}`}
          {calibration.orientationDeg !== undefined &&
            ` · ${calibration.orientationDeg}°`}
        </p>
      )}
      {!report.response && sources.length === 0 && !calibration && (
        <p className="text-fg-hint">{t('equipment.sources.none')}</p>
      )}
    </section>
  )
}
