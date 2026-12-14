import { useTranslation } from 'react-i18next'

import type { MixingStatus } from '../types'
import { consoleTitle } from '../utils/consoleTitle'

interface MixingStateBarProps {
  status: MixingStatus | undefined
}

/** What the mixer is doing, always in view: connected to which console, or why not. */
export function MixingStateBar({ status }: MixingStateBarProps) {
  const { t } = useTranslation('mixing')
  const state = status?.state ?? 'disconnected'
  const isConnected = state === 'connected'

  return (
    <div
      data-testid="mixing-state-bar"
      data-state={state}
      className="flex min-h-10 min-w-0 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-sm"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${isConnected ? 'bg-ok' : 'bg-fg-hint'}`}
      />
      <span className="truncate font-medium text-fg">
        {t(`state.${state}`)}
      </span>
      {status?.console && (
        <span className="truncate text-fg-hint">
          {consoleTitle(status.console, t)}
        </span>
      )}
    </div>
  )
}
