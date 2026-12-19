import { Cpu, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SidebarSubmenuVariant } from '~/ui/sidebar/sidebar-submenu-types'
import { MixingSidebarViewLink } from './MixingSidebarViewLink'
import { useCurrentMixingView } from '../../hooks/useCurrentMixingView'
import { useVisibleMixingViews } from '../../hooks/useVisibleMixingViews'
import { groupViewsByMixer } from '../../utils/groupViewsByMixer'

interface MixingSidebarViewsProps {
  variant: SidebarSubmenuVariant
  onNavigate: () => void
}

const INDENT: Record<SidebarSubmenuVariant, string> = {
  inline: 'pr-3 pl-[42px] md:pr-2.5 md:pl-10',
  flyout: 'px-2.5',
}

/**
 * Mixing's views in the sidebar, in their order (the keys 1-8), under the
 * mixer they work on: the console's, then the virtual mixer's, then
 * Settings and Agents, which work on both.
 */
export function MixingSidebarViews({
  variant,
  onNavigate,
}: MixingSidebarViewsProps) {
  const { t } = useTranslation('sidebar')
  const current = useCurrentMixingView()
  const views = useVisibleMixingViews(current ?? undefined)
  return groupViewsByMixer(views).map(({ mixer, views: onMixer }) => {
    const name = mixer && t(`mixers.${mixer}`)
    const Icon = mixer === 'console' ? SlidersHorizontal : Cpu
    return (
      <div
        key={mixer ?? 'both'}
        role="group"
        aria-label={name ?? undefined}
        className="flex flex-col gap-0.5"
      >
        {/* Views on both mixers, after a rule in line with the views' text. */}
        {!mixer && (
          <span
            aria-hidden="true"
            className={`my-1 h-px bg-line ${variant === 'inline' ? 'mr-3 ml-[42px] md:mr-2.5 md:ml-10' : 'mx-2.5'}`}
          />
        )}
        {name && (
          <p
            aria-hidden="true"
            className={`flex items-center gap-1.5 pt-1.5 pb-0.5 text-xs text-fg-hint ${INDENT[variant]}`}
          >
            <Icon strokeWidth={1.5} className="h-3 w-3 shrink-0" />
            <span className="truncate">{name}</span>
          </p>
        )}
        {onMixer.map((view) => (
          <MixingSidebarViewLink
            key={view}
            view={view}
            isCurrent={view === current}
            variant={variant}
            onNavigate={onNavigate}
          />
        ))}
      </div>
    )
  })
}
