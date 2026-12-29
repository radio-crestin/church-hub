import { CircleAlert } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import { AcousticsResults } from './AcousticsResults'
import { MixingNotice } from '../../../components/MixingNotice'
import { NotOnMixer } from '../../../components/NotOnMixer'
import { useMixerTraits } from '../../../hooks/useMixerTraits'
import { useMeasurementResults } from '../../hooks/useMeasurementResults'
import type { Room } from '../../types'

/**
 * A room's acoustics from a measurement: each speaker's response with the
 * EQ that corrects it, the reverb time, the peaks and dips, and how the
 * speakers line up. The newest measurement shows unless one is picked.
 */
interface AcousticsTabProps {
  room: Room
  /** The measurement shown; null shows the newest. */
  picked: string | null
  onPick: (measurementId: string) => void
}

export function AcousticsTab({ room, picked, onPick }: AcousticsTabProps) {
  const { t } = useTranslation('mixing')
  const selectId = useId()
  const measurements = [...room.measurements].sort((a, b) =>
    b.date.localeCompare(a.date),
  )
  const measurementId =
    measurements.find((m) => m.id === picked)?.id ?? measurements[0]?.id ?? null
  const results = useMeasurementResults(room.id, measurementId)
  const traits = useMixerTraits()

  if (!measurementId) {
    return traits?.roomMeasurement === false ? (
      <NotOnMixer feature="roomMeasurement" />
    ) : (
      <p className="text-sm text-fg-hint" data-testid="room-acoustics-empty">
        {t('rooms.acoustics.noMeasurement')}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4" data-testid="room-acoustics">
      {measurements.length > 1 && (
        <div className="flex max-w-sm flex-col gap-1.5">
          <Label htmlFor={selectId}>{t('rooms.acoustics.measurement')}</Label>
          <NativeSelect
            id={selectId}
            value={measurementId}
            options={measurements.map((m) => ({ value: m.id, label: m.title }))}
            onChange={onPick}
            testId="room-acoustics-measurement"
          />
        </div>
      )}
      {results.error && (
        <MixingNotice icon={CircleAlert} testId="room-acoustics-error">
          {results.error.message}
        </MixingNotice>
      )}
      {results.data && !results.data.analysed && (
        <p
          className="text-sm text-fg-hint"
          data-testid="room-acoustics-pending"
        >
          {t('rooms.acoustics.notAnalysed')}
        </p>
      )}
      {results.data?.analysed && (
        <AcousticsResults room={room} results={results.data} />
      )}
    </div>
  )
}
