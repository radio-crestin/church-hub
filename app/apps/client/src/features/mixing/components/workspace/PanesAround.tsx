import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
  Workspace,
  type WorkspaceColumn,
  type WorkspaceLayout,
  type WorkspacePanel,
} from '~/features/workspace'
import { PanelSheet } from '~/ui/modal/PanelSheet'
import { PANE_ICONS } from './barIcons'
import { PaneContent } from './PaneContent'
import { useIsWide } from './useIsWide'
import { usePaneTitle } from './usePaneTitle'
import { useMixingPanes } from '../../hooks/useMixingPanes'
import { MIXING_VIEW_ICONS } from '../../tabs/utils/mixingViewIcons'
import { AgentWaitingNotice } from '../../terminals/components/AgentWaitingNotice'
import type { MixingPane, MixingView } from '../../types'

/** The channel's pane under the faders, the others at their right. */
const LAYOUT: WorkspaceLayout = {
  columns: [
    { id: 'col-view', panelIds: ['view', 'detail'] },
    { id: 'col-side', panelIds: ['changes', 'agent', 'guides'] },
  ],
}

/** The channel's pane opens this tall; the page's minimum height below counts it. */
const DETAIL_HEIGHT = '22rem'

const columnSizes = (columns: WorkspaceColumn[]): string[] =>
  columns.length > 1 ? ['66%', '34%'] : ['100%']

interface PanesAroundProps {
  view: MixingView
  /** A console's faders: a channel's pane can be under them. */
  showsStrips: boolean
  /** The page itself. */
  children: ReactNode
}

/**
 * One of Mixer's pages with the panes opened around it, each resized from the
 * divider beside it. On a phone or a narrow window the open pane is a sheet
 * over the page.
 */
export function PanesAround({ view, showsStrips, children }: PanesAroundProps) {
  const { t } = useTranslation('mixing')
  const isWide = useIsWide()
  const { open, closeSheet, onHiddenPanelsChange, workspaceRef } =
    useMixingPanes()
  const titleOf = usePaneTitle()
  const shown = open.filter((pane) => pane !== 'detail' || showsStrips)

  if (!isWide) {
    const [pane] = shown
    return (
      // At least the height the page has left, for a page with little in it.
      <div className="flex min-w-0 flex-1 flex-col *:shrink-0 *:grow">
        {children}
        <PanelSheet
          isOpen={!!pane}
          onClose={closeSheet}
          testId="mixing-pane-sheet"
        >
          {pane && <PaneContent pane={pane} view={view} />}
          {pane && view === 'agents' && <AgentWaitingNotice isOverChat />}
        </PanelSheet>
      </div>
    )
  }

  const panel = (id: MixingPane): WorkspacePanel => ({
    id,
    title: titleOf(id),
    icon: PANE_ICONS[id],
    defaultSize: id === 'detail' ? DETAIL_HEIGHT : undefined,
    available: shown.includes(id),
    render: () => <PaneContent pane={id} view={view} />,
  })

  return (
    // Down to the window's edge, but for the gap the bar has over it. Never shorter than the strips (tall ones need more) and the channel's open pane: a short window scrolls instead.
    <div
      className={`flex min-h-0 flex-1 flex-col lg:-mt-1 lg:-mb-3 ${
        shown.includes('detail')
          ? 'lg:min-h-[calc(34.25rem+22rem)] lg:has-[[data-strip-size=tall]]:min-h-[calc(46.25rem+22rem)]'
          : 'lg:min-h-[33.5rem] lg:has-[[data-strip-size=tall]]:min-h-[45.5rem]'
      }`}
    >
      <Workspace
        id="mixer"
        panels={[
          {
            id: 'view',
            title: t(`tabs.names.${view}`),
            icon: MIXING_VIEW_ICONS[view],
            render: () => children,
          },
          panel('detail'),
          panel('changes'),
          panel('agent'),
          panel('guides'),
        ]}
        defaultLayout={LAYOUT}
        defaultColumnSizes={columnSizes}
        stacked={false}
        onHiddenPanelsChange={onHiddenPanelsChange}
        controlRef={workspaceRef}
        className="min-h-0 flex-1"
      />
    </div>
  )
}
