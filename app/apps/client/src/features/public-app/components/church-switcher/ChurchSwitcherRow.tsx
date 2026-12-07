import { Check, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ChurchAvatar } from './ChurchAvatar'
import type { SwitcherChurch } from '../../hooks/useSwitcherChurches'

interface ChurchSwitcherRowProps {
  church: SwitcherChurch
  current: boolean
  opening: boolean
  onOpen: () => void
}

/** One church in the switcher: where it is, whether this browser keeps it, and opening it. */
export function ChurchSwitcherRow({
  church,
  current,
  opening,
  onOpen,
}: ChurchSwitcherRowProps) {
  const { t } = useTranslation('sidebar')
  const name = church.name || t('churchSwitcher.unnamed')
  const detail = current
    ? t('churchSwitcher.current')
    : (church.city ?? (church.kept ? t('churchSwitcher.kept') : null))
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={current || opening}
      aria-current={current ? 'true' : undefined}
      className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus disabled:cursor-default disabled:hover:bg-transparent md:min-h-10"
      data-testid="church-switcher-item"
      data-church-id={church.churchId}
    >
      <ChurchAvatar name={name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-fg">
          {name}
        </span>
        {detail && (
          <span className="block truncate text-xs text-fg-hint">{detail}</span>
        )}
      </span>
      {opening ? (
        <Loader2
          strokeWidth={1.5}
          className="h-4 w-4 shrink-0 animate-spin text-fg-label"
          aria-label={t('churchSwitcher.opening')}
        />
      ) : (
        current && (
          <Check strokeWidth={1.5} className="h-4 w-4 shrink-0 text-fg" />
        )
      )}
    </button>
  )
}
