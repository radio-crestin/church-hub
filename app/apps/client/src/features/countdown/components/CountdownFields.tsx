import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { SourceTabs } from '~/features/schedules/media-items/SourceTabs'
import { Input, TimeField } from '~/ui/input'
import { Select } from '~/ui/select'
import { Slider } from '~/ui/slider'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { CountdownPreview } from './CountdownPreview'
import { PlacePicker } from './PlacePicker'
import { COUNTDOWN_ENDINGS, MAX_COUNTDOWN_MINUTES } from '../types'
import {
  type CountdownDraft,
  fromDraft,
  SIZE_RANGE,
} from '../utils/countdownDraft'

interface CountdownFieldsProps {
  draft: CountdownDraft
  onChange: (draft: CountdownDraft) => void
  /** Whether it may also stay over a presentation's next slides. */
  canChooseDisplay: boolean
  /** Whether a presentation goes on after its zero. */
  canContinue: boolean
  /** What is wrong with the time it counts to. */
  timeWarning?: string
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: ReactNode
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="flex justify-between text-sm font-medium text-fg-label"
      >
        {label}
      </label>
      {children}
    </div>
  )
}

/**
 * A countdown's settings: what it counts to, its words and what follows zero
 * on one side; how it looks, with a preview, on the other.
 */
export function CountdownFields({
  draft,
  onChange,
  canChooseDisplay,
  canContinue,
  timeWarning,
}: CountdownFieldsProps) {
  const { t } = useTranslation('countdown')
  const id = useId()
  const set = (change: Partial<CountdownDraft>) =>
    onChange({ ...draft, ...change })
  const { display } = draft
  const look = draft.look[display]
  const setLook = (change: Partial<typeof look>) =>
    set({ look: { ...draft.look, [display]: { ...look, ...change } } })
  const range = SIZE_RANGE[display]
  // While a field is incomplete the preview shows the rest as it is.
  const shown = fromDraft({
    ...draft,
    time: draft.time || '10:00',
    minutes: draft.minutes || 10,
    message: draft.message || ' ',
    atZero: 'stay',
  })

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-7">
      <div className="space-y-4">
        <SourceTabs
          testId="countdown-until"
          value={draft.until}
          onChange={(until) => set({ until })}
          options={[
            { value: 'time', label: t('until.time') },
            { value: 'minutes', label: t('until.minutes') },
          ]}
        />
        {draft.until === 'time' ? (
          <Field label={t('time.label')} htmlFor={`${id}-time`}>
            <div className="flex items-center gap-3">
              <TimeField
                id={`${id}-time`}
                testId="countdown-time-field"
                value={draft.time}
                onChange={(time) => set({ time })}
                className="!w-24 shrink-0 font-semibold"
              />
              <span
                className={`text-xs ${timeWarning ? 'text-warning' : 'text-fg-hint'}`}
              >
                {timeWarning ?? t('time.hint')}
              </span>
            </div>
          </Field>
        ) : (
          <Field label={t('minutes.label')} htmlFor={`${id}-minutes`}>
            <div className="flex items-center gap-3">
              <Input
                id={`${id}-minutes`}
                data-testid="countdown-minutes-field"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_COUNTDOWN_MINUTES}
                value={draft.minutes || ''}
                onChange={(event) => {
                  const minutes = Math.round(Number(event.target.value))
                  set({
                    minutes: Math.min(
                      MAX_COUNTDOWN_MINUTES,
                      Math.max(0, minutes || 0),
                    ),
                  })
                }}
                className="!w-24 shrink-0 font-semibold tabular-nums"
              />
              <span className="text-xs text-fg-hint">{t('minutes.hint')}</span>
            </div>
          </Field>
        )}
        <Field label={t('words.label')} htmlFor={`${id}-title`}>
          <Input
            id={`${id}-title`}
            data-testid="countdown-title-field"
            maxLength={80}
            value={draft.title}
            onChange={(event) => set({ title: event.target.value })}
          />
        </Field>
        <Field label={t('atZero.label')} htmlFor={`${id}-zero`}>
          <Select
            id={`${id}-zero`}
            testId="countdown-at-zero"
            value={draft.atZero}
            onChange={(atZero) => set({ atZero })}
            options={COUNTDOWN_ENDINGS.filter(
              (ending) => canContinue || ending !== 'continue',
            ).map((ending) => ({
              value: ending,
              label:
                ending !== 'continue'
                  ? t(`atZero.${ending}`)
                  : display === 'over'
                    ? t('atZero.continueOver')
                    : t('atZero.continueSlide'),
            }))}
          />
          {draft.atZero === 'message' && (
            <textarea
              aria-label={t('message.label')}
              data-testid="countdown-message-field"
              rows={2}
              maxLength={300}
              value={draft.message}
              onChange={(event) => set({ message: event.target.value })}
              className="block w-full resize-none rounded-[10px] border-0 bg-field px-3 py-2 text-base text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:text-sm"
            />
          )}
        </Field>
        <SwitchRow
          label={t('fadeMusic')}
          checked={draft.fadeMusic}
          onCheckedChange={(fadeMusic) => set({ fadeMusic })}
          testId="countdown-fade-music"
        />
      </div>

      <div className="space-y-4">
        {shown && <CountdownPreview config={shown} />}
        {canChooseDisplay && (
          <SourceTabs
            testId="countdown-display"
            value={display}
            onChange={(next) => set({ display: next })}
            options={[
              { value: 'slide', label: t('display.slide') },
              { value: 'over', label: t('display.over') },
            ]}
          />
        )}
        <div className="flex flex-wrap items-start gap-x-7 gap-y-4">
          <div className="min-w-40 flex-1">
            <Field
              label={
                <>
                  {t('size')}
                  <span className="tabular-nums text-fg-hint">
                    {look.size}%
                  </span>
                </>
              }
            >
              <Slider
                label={t('size')}
                testId="countdown-size"
                value={[look.size]}
                onValueChange={([size]) => setLook({ size })}
                min={range.min}
                max={range.max}
                showValue={false}
              />
            </Field>
          </div>
          <Field label={t('place.label')}>
            <PlacePicker
              value={look.place}
              onChange={(place) => setLook({ place })}
            />
          </Field>
        </div>
      </div>
    </div>
  )
}
