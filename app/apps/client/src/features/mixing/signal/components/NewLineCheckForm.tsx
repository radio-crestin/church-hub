import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import type { MixStrip } from '../../types'
import type { SignalKind } from '../types'

const KINDS: SignalKind[] = ['voice', 'pink-noise', 'sweep']

interface NewLineCheckFormProps {
  channels: MixStrip[]
  isConnected: boolean
  onStarted: () => void
  onCancel?: () => void
}

/** Choosing the mics to walk to (the named channels to start with) and the signal, then making the phone's page. */
export function NewLineCheckForm({
  channels,
  isConnected,
  onStarted,
  onCancel,
}: NewLineCheckFormProps) {
  const { t } = useTranslation('mixing')
  const named = channels.filter((strip) => strip.name.trim())
  // Every named channel until the user picks: the channels may load after the form opens.
  const [picked, setPicked] = useState<Set<number> | null>(null)
  const chosen = picked ?? new Set(named.map((strip) => strip.number))
  const [kind, setKind] = useState<SignalKind>('voice')
  const start = useMixingToolAction('signal', 'signal_phone_start')
  const label = (strip: MixStrip) =>
    strip.name.trim() || t('lineCheck.channel', { number: strip.number })

  if (!isConnected)
    return <p className="text-sm text-fg-hint">{t('lineCheck.connectFirst')}</p>

  const toggle = (number: number) =>
    setPicked(() => {
      const next = new Set(chosen)
      if (next.has(number)) next.delete(number)
      else next.add(number)
      return next
    })

  const submit = () =>
    start.mutate(
      {
        title: t('lineCheck.pageTitle'),
        signal: { kind },
        steps: channels
          .filter((strip) => chosen.has(strip.number))
          .map((strip) => ({ label: label(strip), channel: strip.number })),
      },
      { onSuccess: onStarted },
    )

  return (
    <div
      data-testid="line-check-new"
      className="flex flex-col gap-3 rounded-lg bg-field p-3"
    >
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-fg-label">
          {t('lineCheck.mics')}
        </legend>
        <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto scrollbar-thin">
          {channels.map((strip) => {
            const on = chosen.has(strip.number)
            return (
              <button
                key={strip.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(strip.number)}
                className={`min-h-11 rounded-lg px-3 text-sm sm:min-h-9 ${
                  on
                    ? 'bg-selected text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
                    : 'bg-panel text-fg-label'
                }`}
              >
                <span className="tabular-nums text-fg-hint">
                  {strip.number}
                </span>{' '}
                {label(strip)}
              </button>
            )
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-fg-label">
          {t('lineCheck.signal')}
        </legend>
        <div className="inline-flex flex-wrap gap-1 rounded-lg bg-panel p-1">
          {KINDS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={kind === option}
              onClick={() => setKind(option)}
              className={`min-h-11 rounded-md px-3 text-sm sm:min-h-8 ${
                kind === option ? 'bg-selected text-fg' : 'text-fg-label'
              }`}
            >
              {t(`signal.kinds.${option}`)}
            </button>
          ))}
        </div>
      </fieldset>
      {start.error && (
        <p role="alert" className="text-sm text-fg-body">
          {start.error.message}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          size="lg"
          className="sm:h-9"
          disabled={chosen.size === 0 || start.isPending}
          onClick={submit}
          data-testid="line-check-start"
        >
          {t('lineCheck.start', { count: chosen.size })}
        </Button>
        {onCancel && (
          <Button
            variant="ghost"
            size="lg"
            className="sm:h-9"
            onClick={onCancel}
          >
            {t('lineCheck.cancel')}
          </Button>
        )}
      </div>
    </div>
  )
}
