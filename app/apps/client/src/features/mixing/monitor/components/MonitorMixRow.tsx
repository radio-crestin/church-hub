import { Headphones } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface MonitorMixRowProps {
  mixKey: string
  label: string
  /** "USB 17-18", "Not on USB", what the solo row hears, or why it can't. */
  hint: string
  /** It can be heard now (on USB, or a working solo loop). */
  playable: boolean
  /** This device hears it now. */
  active: boolean
  listeners: number
  onListen: () => void
  /** Routing actions (Route to USB, Release), for those who may change the console. */
  actions?: ReactNode
  /** The routing plan, opened under the row. */
  children?: ReactNode
}

/**
 * One mix in Monitor audio: its name, where it is on USB and who listens,
 * and its Listen toggle (Ableton's Cue): pressed (blue) while this device
 * hears it.
 */
export function MonitorMixRow({
  mixKey,
  label,
  hint,
  playable,
  active,
  listeners,
  onListen,
  actions,
  children,
}: MonitorMixRowProps) {
  const { t } = useTranslation('mixing')
  return (
    <li
      data-testid={`monitor-mix-${mixKey}`}
      className="flex flex-col gap-2 py-2"
    >
      <div className="flex min-h-11 items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-fg">{label}</p>
          <p className="truncate text-xs text-fg-hint">
            {hint}
            {listeners > 0 &&
              ` · ${t('monitor.listeners', { count: listeners })}`}
          </p>
        </div>
        {actions}
        {playable && (
          <button
            type="button"
            aria-pressed={active}
            aria-label={t('monitor.listenLabel', { name: label })}
            onClick={onListen}
            data-testid={`monitor-listen-${mixKey}`}
            className={`flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus focus-visible:ring-offset-1 ${
              active
                ? 'bg-primary text-white'
                : 'bg-field text-fg-label hover:bg-hover hover:text-fg'
            }`}
          >
            <Headphones
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-4 w-4"
            />
            {t('monitor.listen')}
          </button>
        )}
      </div>
      {children}
    </li>
  )
}
