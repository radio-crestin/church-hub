import { ChevronRight } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Checkbox } from '~/ui/checkbox'
import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import { SegmentedTabs } from '../../../agents/components/SegmentedTabs'
import type { RingOutChoice } from '../../ringout/types'

interface RingoutFieldsProps {
  mics: { value: string; label: string }[]
  intos: { value: string; label: string }[]
  value: RingOutChoice
  onChange: (next: Partial<RingOutChoice>) => void
  disabled: boolean
}

const RAISES = ['send', 'output'] as const
const FINISHES = ['safe', 'start'] as const
const MAX_DB = [0, 1, 2, 3, 4, 5, 6]
const NOTCHES = [1, 2, 3, 4, 5, 6]
const SAFETY_DBFS = [-12, -9, -6, -3]

/** Which mic into which mix, what goes up and how far; the rarer limits behind "More limits". */
export function RingoutFields({
  mics,
  intos,
  value,
  onChange,
  disabled,
}: RingoutFieldsProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const toMain = value.into === 'main'
  const numbers = (list: number[], key: string) =>
    list.map((n) => ({ value: String(n), label: t(key, { n, count: n }) }))

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${id}-mic`}>{t('rooms.ringout.setup.mic')}</Label>
          <NativeSelect
            id={`${id}-mic`}
            value={String(value.micChannel)}
            options={mics}
            onChange={(mic) => onChange({ micChannel: Number(mic) })}
            disabled={disabled}
            testId="room-ringout-mic"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${id}-into`}>{t('rooms.ringout.setup.into')}</Label>
          <NativeSelect
            id={`${id}-into`}
            value={String(value.into)}
            options={intos}
            onChange={(into) =>
              onChange({ into: into === 'main' ? 'main' : Number(into) })
            }
            disabled={disabled}
            testId="room-ringout-into"
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-fg-label">
          {t('rooms.ringout.setup.raise')}
        </span>
        <SegmentedTabs
          label={t('rooms.ringout.setup.raise')}
          options={RAISES}
          value={value.raise}
          onChange={(raise) => onChange({ raise })}
          optionLabel={(raise) =>
            t(
              raise === 'send' && toMain
                ? 'rooms.ringout.raise.channel'
                : `rooms.ringout.raise.${raise}`,
            )
          }
          testId="room-ringout-raise"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${id}-max`}>{t('rooms.ringout.setup.max')}</Label>
          <NativeSelect
            id={`${id}-max`}
            value={String(value.maxDb)}
            options={numbers(MAX_DB, 'rooms.ringout.setup.maxOption')}
            onChange={(max) => onChange({ maxDb: Number(max) })}
            disabled={disabled}
            testId="room-ringout-max"
          />
        </div>
        <Checkbox
          checked={value.stopAtFirstRing}
          onCheckedChange={(stopAtFirstRing) => onChange({ stopAtFirstRing })}
          label={t('rooms.ringout.setup.firstRing')}
          disabled={disabled}
          className="min-h-9 max-md:min-h-11"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-fg-label">
          {t('rooms.ringout.setup.finish')}
        </span>
        <SegmentedTabs
          label={t('rooms.ringout.setup.finish')}
          options={FINISHES}
          value={value.finish}
          onChange={(finish) => onChange({ finish })}
          optionLabel={(finish) => t(`rooms.ringout.finish.${finish}`)}
          testId="room-ringout-finish"
        />
        <p className="text-sm text-fg-hint">
          {t(`rooms.ringout.finishHint.${value.finish}`)}
        </p>
      </div>
      <details className="group" data-testid="room-ringout-more">
        <summary className="flex h-8 w-fit cursor-pointer list-none items-center gap-1 rounded-lg pr-2 text-sm font-medium text-fg-label hover:text-fg max-md:h-11 [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden="true"
            strokeWidth={1.5}
            className="h-4 w-4 group-open:rotate-90"
          />
          {t('rooms.ringout.setup.more')}
        </summary>
        <div className="grid gap-3 pt-2 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`${id}-notches`}>
              {t('rooms.ringout.setup.notches')}
            </Label>
            <NativeSelect
              id={`${id}-notches`}
              value={String(value.maxNotches)}
              options={numbers(NOTCHES, 'rooms.ringout.setup.notchesOption')}
              onChange={(n) => onChange({ maxNotches: Number(n) })}
              disabled={disabled}
              testId="room-ringout-notches"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`${id}-safety`}>
              {t('rooms.ringout.setup.safety')}
            </Label>
            <NativeSelect
              id={`${id}-safety`}
              value={String(value.maxLevelDbfs)}
              options={numbers(SAFETY_DBFS, 'rooms.ringout.setup.safetyOption')}
              onChange={(dbfs) => onChange({ maxLevelDbfs: Number(dbfs) })}
              disabled={disabled}
              testId="room-ringout-safety"
            />
          </div>
          <p className="text-sm text-fg-hint sm:col-span-2">
            {t('rooms.ringout.setup.safetyHint')}
          </p>
        </div>
      </details>
    </div>
  )
}
