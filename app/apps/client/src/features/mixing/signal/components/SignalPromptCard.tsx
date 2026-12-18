import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { SignalPrompt } from '../types'

interface SignalPromptCardProps {
  prompt: SignalPrompt
  onTap: () => void
  onSkip: () => void
}

type Phase =
  | { kind: 'waiting' }
  | { kind: 'counting'; left: number }
  | { kind: 'recording'; left: number }
  | { kind: 'skipped' }

/**
 * A one-button prompt ("Clap for 8 s after tapping Start"): the only thing to
 * tap while it is up, with a quiet Skip under it. The tap is told to the
 * computer at once (its time cuts the window), then the page counts down and
 * says how long it records.
 */
export function SignalPromptCard({
  prompt,
  onTap,
  onSkip,
}: SignalPromptCardProps) {
  const { t } = useTranslation('mixing')
  const [phase, setPhase] = useState<Phase>({ kind: 'waiting' })

  useEffect(() => {
    if (phase.kind !== 'counting' && phase.kind !== 'recording') return
    if (phase.left <= 0) {
      if (phase.kind === 'counting')
        setPhase({ kind: 'recording', left: prompt.seconds ?? 0 })
      return
    }
    const timer = setTimeout(
      () => setPhase({ ...phase, left: phase.left - 1 }),
      1000,
    )
    return () => clearTimeout(timer)
  }, [phase, prompt.seconds])

  const tap = () => {
    onTap()
    navigator.vibrate?.(30)
    setPhase(
      prompt.countdownS
        ? { kind: 'counting', left: prompt.countdownS }
        : { kind: 'recording', left: prompt.seconds ?? 0 },
    )
  }

  return (
    <section
      data-testid="signal-prompt"
      className="flex flex-col items-center gap-4 rounded-xl border border-line bg-panel p-5 text-center"
    >
      <p className="text-base text-fg">{prompt.text}</p>
      {phase.kind === 'waiting' && (
        <>
          <button
            type="button"
            onClick={tap}
            data-testid="signal-prompt-go"
            className="h-14 min-w-44 rounded-xl bg-primary px-7 text-base font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-app active:scale-[0.98]"
          >
            {prompt.button || t('signal.prompt.start')}
          </button>
          <button
            type="button"
            onClick={() => {
              onSkip()
              setPhase({ kind: 'skipped' })
            }}
            className="min-h-11 px-3 text-sm text-fg-label underline underline-offset-4"
          >
            {t('signal.prompt.skip')}
          </button>
        </>
      )}
      {phase.kind === 'counting' && (
        <p className="text-lg font-semibold tabular-nums text-fg">
          {phase.left}
        </p>
      )}
      {phase.kind === 'recording' && (
        <p className="text-base font-medium text-fg tabular-nums">
          {phase.left > 0
            ? t('signal.prompt.recording', { seconds: phase.left })
            : prompt.seconds
              ? t('signal.prompt.done')
              : t('signal.prompt.recordingNoTime')}
        </p>
      )}
      {phase.kind === 'skipped' && (
        <p className="text-sm text-fg-label">{t('signal.prompt.skipped')}</p>
      )}
    </section>
  )
}
