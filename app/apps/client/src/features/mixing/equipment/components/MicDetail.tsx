import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { CompensationEq } from './CompensationEq'
import { ImportPanel } from './ImportPanel'
import { MicResponse } from './MicResponse'
import { MicSources } from './MicSources'
import { PolarPlot } from './PolarPlot'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { useMicProfile } from '../hooks/useMicProfile'
import { useMicReport } from '../hooks/useMicReport'
import type { EquipmentMic, PolarPattern } from '../types'
import { dbText } from '../utils/dbText'

interface MicDetailProps {
  mic: EquipmentMic
  canSetup: boolean
  onRemove: () => void
}

/** An open mic: its response chart and pickup pattern, the EQ that evens it out, where it all comes from, and imports. */
export function MicDetail({ mic, canSetup, onRemove }: MicDetailProps) {
  const { t } = useTranslation('mixing')
  const [pattern, setPattern] = useState<PolarPattern | undefined>(undefined)
  const report = useMicReport(mic.id, pattern)
  const profile = useMicProfile(mic.id)
  const data = report.data
  const meta = [
    mic.micType && t(`stage.micTypes.${mic.micType}`),
    t(`equipment.purposes.${mic.purpose}`),
    mic.builtIn ? t('equipment.builtIn') : t('equipment.yours'),
  ].filter(Boolean)

  return (
    <div className="flex flex-col gap-3" data-testid="mixing-equipment-detail">
      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="mb-3 flex flex-wrap items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-fg">{mic.name}</h2>
            <p className="text-xs text-fg-hint">{meta.join(' · ')}</p>
          </div>
          {!mic.builtIn && (
            <Button
              variant="ghost"
              className="h-11 md:h-9"
              disabled={!canSetup}
              onClick={onRemove}
              data-testid="mixing-equipment-remove"
            >
              {t('stage.remove')}
            </Button>
          )}
        </div>
        {report.isError ? (
          <p className="text-sm text-fg" role="alert">
            {report.error.message}
          </p>
        ) : !data ? (
          <p className="text-sm text-fg-hint">{t('equipment.loading')}</p>
        ) : (
          <div className="flex flex-col gap-4">
            <MicResponse report={data} />
            {data.polar && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <PolarPlot
                  pattern={data.polar.pattern}
                  nullsDeg={data.polar.nullsDeg}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  {mic.patterns.length > 1 && (
                    <SegmentedTabs
                      label={t('equipment.polar.pattern')}
                      options={mic.patterns}
                      value={data.polar.pattern}
                      onChange={setPattern}
                      optionLabel={(p) => t(`equipment.patterns.${p}`)}
                      testId="mixing-equipment-pattern"
                    />
                  )}
                  <p className="text-sm text-fg">
                    {t(`equipment.patterns.${data.polar.pattern}`)}
                  </p>
                  <p className="text-xs tabular-nums text-fg-label">
                    {t('equipment.polar.rearSide', {
                      rear: dbText(data.polar.rearDb),
                      side: dbText(data.polar.sideDb),
                    })}
                  </p>
                  {data.polar.nullsDeg.length > 0 && (
                    <p className="text-xs text-fg-label">
                      {t('equipment.polar.nulls', {
                        angles: data.polar.nullsDeg
                          .map((d) => `${d}°`)
                          .join(', '),
                      })}
                    </p>
                  )}
                  {data.polar.note && (
                    // The library's own note, in English as its datasheets are.
                    <p className="text-xs text-fg-hint" lang="en">
                      {data.polar.note}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {data && (
        <div className="grid gap-3 xl:grid-cols-2">
          {data.response && (
            <div className="rounded-xl border border-line bg-panel p-4">
              <CompensationEq bands={data.response.compensationEq} />
            </div>
          )}
          <div className="rounded-xl border border-line bg-panel p-4">
            <MicSources report={data} profile={profile.data} />
          </div>
        </div>
      )}
      <div className="rounded-xl border border-line bg-panel p-4">
        <ImportPanel
          key={mic.id}
          micId={mic.id}
          kind={mic.purpose === 'measurement' ? 'calibration' : 'response'}
          canSetup={canSetup}
        />
      </div>
    </div>
  )
}
