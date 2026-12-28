import type { WorkspacePanel } from '../types'

interface WorkspaceEdgeTabsProps {
  side: 'left' | 'right'
  panels: WorkspacePanel[]
  /** Tabs at the foot of this side: the panels that sit under the open one. */
  footPanels?: WorkspacePanel[]
}

const NONE: WorkspacePanel[] = []

/** The closed panels' names on the edge where they sit: a click opens one there again. Nothing without any. */
export function WorkspaceEdgeTabs({
  side,
  panels,
  footPanels = NONE,
}: WorkspaceEdgeTabsProps) {
  if (panels.length + footPanels.length === 0) return null
  return (
    <div
      data-testid={`workspace-edge-${side}`}
      data-tooltip-side={side === 'left' ? 'right' : 'left'}
      className={`flex shrink-0 flex-col gap-1 ${side === 'left' ? 'pr-2' : 'pl-2'}`}
    >
      {[...panels, ...footPanels].map((panel) => (
        <button
          key={panel.id}
          type="button"
          onClick={panel.edgeTab?.onOpen}
          data-tooltip={panel.edgeTab?.tooltip}
          data-testid={`workspace-edge-tab-${panel.id}`}
          className={`flex w-8 items-center justify-center rounded-lg border border-line bg-panel pt-3 pb-3 text-[13px] font-medium text-fg-label transition-colors [writing-mode:vertical-rl] hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${
            side === 'left' ? 'rotate-180' : ''
          } ${panel === footPanels[0] ? 'mt-auto' : ''}`}
        >
          {panel.title}
        </button>
      ))}
    </div>
  )
}
