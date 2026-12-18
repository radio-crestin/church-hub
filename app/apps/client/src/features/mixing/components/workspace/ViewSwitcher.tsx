import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { AttentionDot } from '~/ui/attention-dot'
import { Tooltip } from '~/ui/tooltip'
import { VIEW_ICONS } from './viewIcons'
import { TERMINAL_VIEW_PERMISSIONS } from '../../terminals/constants'
import type { MixingView } from '../../types'
import { MIXING_VIEWS } from '../../utils/isMixingView'

interface ViewSwitcherProps {
  value: MixingView
  onChange: (view: MixingView) => void
  /** The left stripe's column of icons (wide), or the bar's row of names. */
  vertical?: boolean
  /** Views where something waits for the person: a blue dot on them. */
  attention?: Partial<Record<MixingView, string>>
}

const NEXT: Record<string, number> = {
  ArrowRight: 1,
  ArrowLeft: -1,
  ArrowDown: 1,
  ArrowUp: -1,
}

/**
 * The views as tabs (arrow keys move along them, 1-5 open one from
 * anywhere): on a wide screen a column of icons on the left stripe, named in
 * their tooltips; on a phone, a row of its own that scrolls sideways, each
 * view one tap away. Agents shows only to who may watch the terminals.
 */
export function ViewSwitcher({
  value,
  onChange,
  vertical = false,
  attention = {},
}: ViewSwitcherProps) {
  const { t } = useTranslation('mixing')
  const { hasAnyPermission } = usePermissions()
  const views = MIXING_VIEWS.filter(
    (view) =>
      view !== 'agents' ||
      view === value ||
      hasAnyPermission(TERMINAL_VIEW_PERMISSIONS),
  )

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = NEXT[event.key]
    if (!step) return
    event.preventDefault()
    const index = Math.max(0, views.indexOf(value))
    const next = views[(index + step + views.length) % views.length]
    if (next) onChange(next)
    const tabs = event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')
    tabs[views.indexOf(next ?? value)]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={t('views.label')}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      onKeyDown={onKeyDown}
      className={
        vertical
          ? 'flex flex-col items-center gap-1'
          : 'flex shrink-0 gap-1 rounded-lg bg-field p-1 max-md:order-last max-md:w-full max-md:overflow-x-auto max-md:[scrollbar-width:none]'
      }
    >
      {views.map((view) => {
        const selected = view === value
        const name = t(`views.${view}`)
        const waits = attention[view]
        const title = t('views.shortcut', {
          view: name,
          key: MIXING_VIEWS.indexOf(view) + 1,
        })
        const tab = (
          <button
            key={view}
            type="button"
            role="tab"
            id={`mixing-view-${view}`}
            aria-selected={selected}
            aria-controls="mixing-view-panel"
            aria-keyshortcuts={String(MIXING_VIEWS.indexOf(view) + 1)}
            tabIndex={selected ? 0 : -1}
            title={vertical ? undefined : title}
            data-testid={`mixing-view-${view}`}
            onClick={(event) => {
              onChange(view)
              event.currentTarget.scrollIntoView({
                block: 'nearest',
                inline: 'nearest',
              })
            }}
            className={`relative shrink-0 rounded-md text-sm font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus ${
              vertical
                ? 'flex h-8 w-8 items-center justify-center rounded-lg'
                : 'h-11 px-3 md:h-8'
            } ${
              selected
                ? 'bg-selected text-fg'
                : `text-fg-label hover:text-fg ${vertical ? 'hover:bg-hover' : ''}`
            }`}
          >
            {vertical ? (
              <ViewIcon view={view} name={name} />
            ) : (
              <span className="relative">{name}</span>
            )}
            {waits && (
              <>
                <span className="sr-only">{`, ${waits}`}</span>
                <AttentionDot testId={`mixing-view-${view}-attention`} />
              </>
            )}
          </button>
        )
        return vertical ? (
          <Tooltip
            key={view}
            content={waits ? `${title} · ${waits}` : title}
            position="right"
          >
            {tab}
          </Tooltip>
        ) : (
          tab
        )
      })}
    </div>
  )
}

function ViewIcon({ view, name }: { view: MixingView; name: string }) {
  const Icon = VIEW_ICONS[view]
  return (
    <>
      {Icon && (
        <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      )}
      <span className="sr-only">{name}</span>
    </>
  )
}
