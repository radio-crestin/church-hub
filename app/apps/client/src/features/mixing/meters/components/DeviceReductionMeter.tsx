import { useTranslation } from 'react-i18next'

import { GainReductionMeter } from './GainReductionMeter'
import { useInfo } from '../../hooks/useInfoLine'
import { useMeterStrip } from '../context/MeterStripContext'
import { useMeterWatch } from '../hooks/useMeterWatch'

const LEVELS = ['levels'] as const

interface DeviceReductionMeterProps {
  device: 'gate' | 'comp'
  /** The device's name, for the info line. */
  name: string
}

/** Beside a gate's or compressor's curve: how far it turns the selected strip down now. */
export function DeviceReductionMeter({
  device,
  name,
}: DeviceReductionMeterProps) {
  const { t } = useTranslation('mixing')
  const stripId = useMeterStrip()
  const info = useInfo(t('meters.deviceReductionInfo', { device: name }))
  useMeterWatch(LEVELS, null, stripId !== null)
  if (!stripId) return null
  return (
    <div {...info} className="flex shrink-0">
      <GainReductionMeter
        stripId={stripId}
        device={device}
        testId={`mixing-${device}-gr`}
        className="h-28 w-1.5"
      />
    </div>
  )
}
