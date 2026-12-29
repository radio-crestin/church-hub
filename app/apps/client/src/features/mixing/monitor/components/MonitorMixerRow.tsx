import { SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface MonitorMixerRowProps {
  name: string
  address: string
  /** It is the one heard now: whether it answers. Left out, a tap connects it. */
  chosen?: { connected: boolean }
  onConnect: () => void
  disabled?: boolean
}

/** A mixer to hear in Monitor audio: a tap connects it, and the window stays open. */
export function MonitorMixerRow({
  name,
  address,
  chosen,
  onConnect,
  disabled,
}: MonitorMixerRowProps) {
  const { t } = useTranslation('mixing')
  const rowClass =
    'flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-1 text-left'
  const body = (
    <>
      <SlidersHorizontal
        aria-hidden="true"
        strokeWidth={1.5}
        className="h-4 w-4 shrink-0 text-fg-hint"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-fg">
          {name}
        </span>
        <span className="block truncate text-xs tabular-nums text-fg-hint">
          {address}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-xs text-fg-label">
        {chosen && (
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${chosen.connected ? 'bg-ok' : 'bg-fg-hint'}`}
          />
        )}
        {t(
          !chosen
            ? 'mixers.connect'
            : chosen.connected
              ? 'mixers.connected'
              : 'mixers.chosen',
        )}
      </span>
    </>
  )
  if (chosen) return <div className={rowClass}>{body}</div>
  return (
    <button
      type="button"
      onClick={onConnect}
      disabled={disabled}
      aria-label={t('mixers.connectLabel', { name })}
      className={`${rowClass} hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-60`}
    >
      {body}
    </button>
  )
}
