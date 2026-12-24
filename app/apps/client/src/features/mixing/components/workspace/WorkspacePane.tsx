import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import type { MixingPane } from '../../types'

interface WorkspacePaneProps {
  pane: MixingPane
  title: string
  /** Left out on a phone, where the pane is a tab and the tabs switch it. */
  onClose?: () => void
  /** The pane's own icon buttons, before Close. */
  actions?: ReactNode
  children: ReactNode
}

/**
 * A pane of the Mixing workspace (the browser, Detail, Changes, the agent):
 * its title, its own buttons and Close over its body, filling the place the workspace gives
 * it. Where that is, and how big, is the operator's (Edit layout).
 */
export function WorkspacePane({
  pane,
  title,
  onClose,
  actions,
  children,
}: WorkspacePaneProps) {
  const { t } = useTranslation('mixing')

  return (
    <aside
      aria-label={title}
      data-testid={`mixing-pane-${pane}`}
      className="flex h-full min-h-0 min-w-0 flex-col rounded-xl border border-line bg-panel"
    >
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-line pl-3 pr-1 max-md:h-12">
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
          {title}
        </h2>
        {actions}
        {onClose && (
          <HeaderIconButton
            label={t('panes.close', { pane: title })}
            onClick={onClose}
          >
            <X strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
        )}
      </div>
      <div className="@container flex min-h-0 flex-1 flex-col overflow-auto scrollbar-thin">
        {children}
      </div>
    </aside>
  )
}
