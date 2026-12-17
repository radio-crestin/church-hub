import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { HeaderIconButton } from '~/ui/button'
import type { MixingPane } from '../../types'

interface WorkspacePaneProps {
  pane: MixingPane
  title: string
  onClose: () => void
  children: ReactNode
}

const PLACE: Record<MixingPane, string> = {
  browser: 'lg:w-62 lg:shrink-0',
  agent: 'lg:w-80 lg:shrink-0',
  detail: 'lg:h-[min(22rem,40vh)] lg:shrink-0',
}

/**
 * A pane beside the view (browser left, agent right, Detail below) on a
 * large screen; on a smaller one a bottom sheet over it, closed with Escape
 * or a tap outside.
 */
export function WorkspacePane({
  pane,
  title,
  onClose,
  children,
}: WorkspacePaneProps) {
  const { t } = useTranslation('mixing')
  const isWide = useMediaQuery('(min-width: 1024px)')
  useCloseOnEscape(!isWide, onClose)

  return (
    <>
      {!isWide && (
        <button
          type="button"
          aria-label={t('panes.close', { pane: title })}
          onClick={onClose}
          className="fixed inset-0 z-30 cursor-default bg-app/60"
        />
      )}
      <aside
        aria-label={title}
        data-testid={`mixing-pane-${pane}`}
        className={`flex min-h-0 min-w-0 flex-col rounded-xl border border-line bg-panel ${PLACE[pane]} max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:max-h-[75dvh] max-lg:rounded-b-none max-lg:shadow-popover`}
      >
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line pl-3 pr-1 max-lg:h-12">
          <h2 className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
            {title}
          </h2>
          <HeaderIconButton
            label={t('panes.close', { pane: title })}
            onClick={onClose}
          >
            <X strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-auto scrollbar-thin">
          {children}
        </div>
      </aside>
    </>
  )
}
