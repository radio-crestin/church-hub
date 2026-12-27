import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { GROUP_ICONS } from './groupIcons'
import type { AutomationType } from '../../types'

interface AutomationGroupProps {
  type: AutomationType
  count: number
  paused: boolean
  /** Lets a paused group go on; none when this person may not. */
  onResume?: () => void
  children: ReactNode
}

/** One type of automations: its name, how many, and its rows. */
export function AutomationGroup({
  type,
  count,
  paused,
  onResume,
  children,
}: AutomationGroupProps) {
  const { t } = useTranslation('automations')
  const Icon = GROUP_ICONS[type]
  const name = t(`groups.${type}`)
  return (
    <section
      aria-label={name}
      data-testid={`automations-${type}`}
      className="rounded-xl border border-line bg-panel"
    >
      <header className="flex min-h-11 items-center gap-2 border-b border-line px-4 py-1.5">
        <Icon
          aria-hidden
          strokeWidth={1.5}
          className="h-[18px] w-[18px] shrink-0 text-fg-label"
        />
        <h2 className="text-[15px] font-semibold text-fg">{name}</h2>
        {count > 0 && <span className="text-sm text-fg-hint">{count}</span>}
        {paused && (
          <span className="ml-auto flex items-center gap-1 text-sm text-fg-label">
            {t('pause.paused')}
            {onResume && (
              <button
                type="button"
                onClick={onResume}
                aria-label={t('pause.resumeGroup', { group: name })}
                className="rounded-md px-2 py-1 font-medium text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus touch:min-h-11"
              >
                {t('pause.resume')}
              </button>
            )}
          </span>
        )}
      </header>
      {children}
    </section>
  )
}
