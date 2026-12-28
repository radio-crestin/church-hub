import type { EdgeTabPanels } from '../service/edgeTabPanels'

/** The closed panels' names on the workspace's right edge: a click opens one again. Nothing without any. */
export function WorkspaceEdgeTabs({ top, foot }: EdgeTabPanels) {
  if (top.length + foot.length === 0) return null
  return (
    <div
      data-testid="workspace-edge"
      data-tooltip-side="left"
      className="flex shrink-0 flex-col gap-1 pl-2"
    >
      {[...top, ...foot].map((panel) => (
        <button
          key={panel.id}
          type="button"
          onClick={panel.edgeTab?.onOpen}
          data-tooltip={panel.edgeTab?.tooltip}
          data-testid={`workspace-edge-tab-${panel.id}`}
          className={`flex w-8 items-center justify-center rounded-lg border border-line bg-panel pt-3 pb-3 text-[13px] font-medium text-fg-label transition-colors [writing-mode:vertical-rl] hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${
            panel === foot[0] ? 'mt-auto' : ''
          }`}
        >
          {panel.title}
        </button>
      ))}
    </div>
  )
}
