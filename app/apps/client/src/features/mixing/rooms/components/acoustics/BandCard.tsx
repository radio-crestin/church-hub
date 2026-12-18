import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { NativeSelect } from '~/ui/select'
import { saidText } from '../../../utils/saidText'
import { MAX_DB, MAX_HZ, MIN_HZ } from '../../acoustics/constants'
import type { PeqBand } from '../../acoustics/types'
import { NumberField } from '../fields/NumberField'

interface BandCardProps {
  index: number
  band: PeqBand
  selected: boolean
  onSelect: () => void
  /** Without it the band is only read (no mixing.control). */
  onChange?: (band: PeqBand) => void
}

const TYPES: PeqBand['type'][] = ['PEQ', 'LShv', 'HShv']

/** One EQ band's numbers under the chart: its shape, frequency, gain and Q, and why it was suggested. */
export function BandCard({
  index,
  band,
  selected,
  onSelect,
  onChange,
}: BandCardProps) {
  const { t, i18n } = useTranslation('mixing')
  const typeId = useId()
  const locked = !onChange
  const testId = `room-eq-band-${index + 1}`
  const set = (fields: Partial<PeqBand>) => onChange?.({ ...band, ...fields })

  return (
    <div
      onFocusCapture={onSelect}
      onPointerDown={onSelect}
      data-testid={testId}
      className={`flex min-w-0 flex-col gap-3 rounded-lg border p-3 ${
        selected ? 'border-line-strong bg-selected' : 'border-line bg-panel'
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">
          {index + 1}
        </span>
        <label htmlFor={typeId} className="sr-only">
          {t('rooms.acoustics.type')}
        </label>
        <div className="min-w-0 flex-1">
          <NativeSelect
            id={typeId}
            value={band.type}
            options={TYPES.map((type) => ({
              value: type,
              label: t(`rooms.acoustics.types.${type}`),
            }))}
            onChange={(type) => set({ type })}
            disabled={locked}
            testId={`${testId}-type`}
          />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <NumberField
          label={t('rooms.acoustics.freq')}
          value={band.freqHz}
          onCommit={(freqHz) => set({ freqHz })}
          disabled={locked}
          suffix="Hz"
          decimals={0}
          min={MIN_HZ}
          max={MAX_HZ}
          testId={`${testId}-freq`}
        />
        <NumberField
          label={t('rooms.acoustics.gain')}
          value={band.gainDb}
          onCommit={(gainDb) => set({ gainDb })}
          disabled={locked}
          suffix="dB"
          decimals={1}
          min={-MAX_DB}
          max={MAX_DB}
          testId={`${testId}-gain`}
        />
        <NumberField
          label="Q"
          value={band.q}
          onCommit={(q) => set({ q })}
          disabled={locked}
          suffix=""
          decimals={2}
          min={0.3}
          max={10}
          testId={`${testId}-q`}
        />
      </div>
      {band.reason && (
        <p className="text-xs text-fg-hint">
          {saidText(band.reason, band.reasonText, t, i18n)}
        </p>
      )}
    </div>
  )
}
