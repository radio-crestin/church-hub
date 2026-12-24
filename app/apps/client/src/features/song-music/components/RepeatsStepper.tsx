import { Minus, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface RepeatsStepperProps {
  repeats: number
  isBusy: boolean
  onChange: (repeats: number) => void
}

/** As many as the server plays a tune (`isRepeats`). */
const MAX_REPEATS = 20

const button =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg disabled:opacity-30 sm:h-9 sm:w-9'

/** How many times a MIDI file's tune plays: once per verse, most often. */
export function RepeatsStepper({
  repeats,
  isBusy,
  onChange,
}: RepeatsStepperProps) {
  const { t } = useTranslation('music')
  return (
    <div className="flex items-center gap-1" role="group">
      <span className="min-w-0 flex-1 text-sm text-fg-body">
        {t('songs.timing.repeats')}
      </span>
      <button
        type="button"
        onClick={() => onChange(repeats - 1)}
        disabled={isBusy || repeats <= 1}
        title={t('songs.timing.fewer')}
        aria-label={t('songs.timing.fewer')}
        data-testid="music-timing-fewer"
        className={button}
      >
        <Minus size={14} strokeWidth={1.75} />
      </button>
      <span
        className="w-8 text-center text-sm font-medium tabular-nums text-fg"
        data-testid="music-timing-repeats"
        aria-live="polite"
      >
        {repeats}
      </span>
      <button
        type="button"
        onClick={() => onChange(repeats + 1)}
        disabled={isBusy || repeats >= MAX_REPEATS}
        title={t('songs.timing.more')}
        aria-label={t('songs.timing.more')}
        data-testid="music-timing-more"
        className={button}
      >
        <Plus size={14} strokeWidth={1.75} />
      </button>
    </div>
  )
}
