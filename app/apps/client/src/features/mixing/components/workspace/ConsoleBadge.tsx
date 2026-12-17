import { useTranslation } from 'react-i18next'

import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useSavedConsoles } from '../../hooks/useSavedConsoles'
import { consoleTitle } from '../../utils/consoleTitle'

interface ConsoleBadgeProps {
  onOpenSetup: () => void
}

/** The console in use: its name, a green dot while it answers, "practice" for the practice mixer. Opens Setup. */
export function ConsoleBadge({ onOpenSetup }: ConsoleBadgeProps) {
  const { t } = useTranslation('mixing')
  const { status } = useMixingConsole()
  const { data: saved } = useSavedConsoles()
  const mixer = status?.console
  const state = status?.state ?? 'disconnected'
  const name =
    saved?.consoles.find((candidate) => candidate.active)?.name ??
    (mixer ? consoleTitle(mixer, t) : t('bar.noConsole'))

  return (
    <button
      type="button"
      onClick={onOpenSetup}
      title={t(`state.${state}`)}
      aria-label={t('bar.consoleLabel', { name, state: t(`state.${state}`) })}
      data-testid="mixing-console-badge"
      data-state={state}
      className="flex h-8 min-w-0 max-w-56 items-center gap-2 rounded-lg px-2 text-sm text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${state === 'connected' ? 'bg-ok' : 'bg-fg-hint'}`}
      />
      <span className="truncate font-medium">{name}</span>
      {mixer?.kind === 'practice' && (
        <span className="shrink-0 rounded-[5px] bg-field px-1.5 text-xs text-fg-hint">
          {t('bar.practice')}
        </span>
      )}
    </button>
  )
}
