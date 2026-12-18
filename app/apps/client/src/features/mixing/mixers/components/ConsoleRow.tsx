import { SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSavedConsoleActions } from '../../hooks/useSavedConsoleActions'
import type { Mixer } from '../types'

/** A console's address as people read it: "192.168.1.20", "Practice mixer". */
function addressText(mixer: Mixer, practice: string): string {
  if (!mixer.console) return ''
  if (mixer.console.kind === 'practice') return practice
  return mixer.console.host
}

/** One console: its name and address; the chosen one says so, another connects on a tap. */
export function ConsoleRow({ mixer }: { mixer: Mixer }) {
  const { t } = useTranslation('mixing')
  const { connect } = useSavedConsoleActions()
  const address = addressText(mixer, t('setup.practice.title'))
  const body = (
    <>
      <SlidersHorizontal
        aria-hidden="true"
        strokeWidth={1.5}
        className="h-4 w-4 shrink-0 text-fg-hint"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-fg">
          {mixer.name}
        </span>
        <span className="block truncate text-xs text-fg-hint">{address}</span>
      </span>
      {mixer.active ? (
        <span className="flex shrink-0 items-center gap-1.5 text-xs text-fg-label">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${mixer.connected ? 'bg-ok' : 'bg-fg-hint'}`}
          />
          {mixer.connected ? t('mixers.connected') : t('mixers.chosen')}
        </span>
      ) : (
        <span className="shrink-0 text-xs text-fg-hint">
          {t('mixers.connect')}
        </span>
      )}
    </>
  )
  const rowClass =
    'flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-1 text-left'
  if (mixer.active) {
    return (
      <div
        data-testid={`mixer-picker-console-${mixer.id}`}
        data-active="true"
        className={rowClass}
      >
        {body}
      </div>
    )
  }
  return (
    <button
      type="button"
      disabled={connect.isPending}
      onClick={() => connect.mutate(mixer.id)}
      data-testid={`mixer-picker-console-${mixer.id}`}
      aria-label={t('mixers.connectLabel', { name: mixer.name })}
      className={`${rowClass} hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-60`}
    >
      {body}
    </button>
  )
}
