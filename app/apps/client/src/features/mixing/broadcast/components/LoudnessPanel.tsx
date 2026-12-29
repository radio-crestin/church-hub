import { RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { LufsReadout } from './LufsReadout'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMeterValue } from '../../meters/hooks/useMeterValue'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import { dbText } from '../utils/dbText'

/** The loudest a stream should peak, in dBTP: above it a platform's encoder may clip. */
const TRUE_PEAK_LIMIT = -1

/**
 * How loud the stream is (momentary, short-term, integrated LUFS against the target), its loudness range and true
 * peak (orange above −1 dBTP), and a reset for the integrated value at the start of a service.
 */
export function LoudnessPanel({ target }: { target: number }) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const reset = useBroadcastAction<Record<string, never>>(
    'broadcast_reset_loudness',
  )
  const truePeak = useMeterValue('broadcast:tp')
  const range = useMeterValue('broadcast:lra')
  const hot = truePeak !== null && truePeak > TRUE_PEAK_LIMIT
  return (
    <section
      aria-label={t('broadcast.loudness.title')}
      data-testid="broadcast-loudness"
      className="flex items-center gap-x-4 rounded-xl border border-line bg-panel px-3 py-1.5 text-sm"
    >
      <div className="flex min-w-0 flex-1 flex-wrap gap-x-4">
        <LufsReadout
          meter="m"
          label={t('broadcast.loudness.momentary')}
          target={target}
        />
        <LufsReadout
          meter="s"
          label={t('broadcast.loudness.shortTerm')}
          target={target}
        />
        <LufsReadout
          meter="i"
          label={t('broadcast.loudness.integrated')}
          target={target}
        />
        <span className="flex items-baseline gap-1.5">
          <span className="text-fg-hint">{t('broadcast.loudness.range')}</span>
          <span className="font-semibold tabular-nums text-fg">
            {dbText(range)}
          </span>
          <span className="text-xs text-fg-hint">LU</span>
        </span>
        <span
          className="flex items-baseline gap-1.5"
          data-testid="broadcast-tp"
        >
          <span className="text-fg-hint">
            {t('broadcast.loudness.truePeak')}
          </span>
          <span
            className={`font-semibold tabular-nums ${hot ? 'text-warning' : 'text-fg'}`}
          >
            {dbText(truePeak)}
          </span>
          <span className="text-xs text-fg-hint">dBTP</span>
        </span>
        <span className="text-fg-hint">
          {t('broadcast.loudness.target', { target })}
        </span>
      </div>
      {canControl && (
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0"
          disabled={reset.isPending}
          onClick={() => reset.run({})}
          data-testid="broadcast-loudness-reset"
        >
          <RotateCcw size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('broadcast.loudness.reset')}
        </Button>
      )}
    </section>
  )
}
