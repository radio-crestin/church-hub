import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { SignalPrompt } from '../types'

interface SignalPromptCardProps {
  prompt: SignalPrompt
  /** The button: listening starts from this moment (after the countdown). */
  onStart: () => void
  onSkip: () => void
}

/**
 * The sound desk's one-button prompt ("Clap steadily for 8 s after tapping Start"): the tap starts the listening, so
 * nothing waits on a reply in a chat. After the tap it counts down, then says how long it listens. Keyed by its
 * prompt where it is shown, so a new prompt starts untapped.
 */
export function SignalPromptCard({
  prompt,
  onStart,
  onSkip,
}: SignalPromptCardProps) {
  const { t } = useTranslation('mixing')
  const [tappedAt, setTappedAt] = useState<number | null>(null)
  const now = useTicks(tappedAt !== null)

  const elapsedS = tappedAt === null ? 0 : (now - tappedAt) / 1000
  const countdown = Math.ceil((prompt.countdownS ?? 0) - elapsedS)
  const left = Math.ceil(
    (prompt.countdownS ?? 0) + prompt.seconds - Math.max(0, elapsedS),
  )
  const status =
    tappedAt === null
      ? null
      : countdown > 0
        ? t('signal.prompt.countdown', { count: countdown })
        : t('signal.prompt.listening', { count: Math.max(0, left) })

  return (
    <section
      data-testid="signal-prompt"
      className="flex flex-col gap-4 rounded-xl border border-line bg-panel p-4"
    >
      <p className="text-xs text-fg-hint">{t('signal.messageFrom')}</p>
      <p className="text-base text-fg-body [overflow-wrap:anywhere]">
        {prompt.text}
      </p>
      <button
        type="button"
        data-testid="signal-prompt-start"
        disabled={tappedAt !== null}
        onClick={() => {
          setTappedAt(Date.now())
          navigator.vibrate?.(30)
          onStart()
        }}
        className="h-14 rounded-xl bg-primary px-6 text-base font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-panel active:scale-[0.98] disabled:opacity-50"
      >
        {prompt.button ?? t('signal.prompt.start')}
      </button>
      {status ? (
        <p
          role="status"
          aria-live="polite"
          data-testid="signal-prompt-status"
          className="text-center text-sm text-fg-label"
        >
          {status}
        </p>
      ) : (
        <button
          type="button"
          data-testid="signal-prompt-skip"
          onClick={onSkip}
          className="mx-auto min-h-11 px-4 text-sm text-fg-label underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          {t('signal.prompt.skip')}
        </button>
      )}
    </section>
  )
}

/** The time now, ticking four times a second while `on` (the countdown shows), never otherwise. */
function useTicks(on: boolean): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!on) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [on])
  return now
}
