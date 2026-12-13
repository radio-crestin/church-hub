import {
  ChevronLeft,
  ChevronRight,
  GripHorizontal,
  GripVertical,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Separator } from 'react-resizable-panels'

interface WorkspaceSeparatorProps {
  /** Direction of the group the separator sits in. */
  orientation: 'horizontal' | 'vertical'
  /**
   * Puts a hide/show button on a column divider for the column to its right,
   * so the operator can give the rest of the page its width in one click.
   */
  columnToggle?: {
    collapsed: boolean
    onToggle: () => void
    /** What the column holds, for the button's name. */
    holds: 'side' | 'preview'
    /** The column is the last one, against the page's right edge. */
    atEnd: boolean
    /** The column before it is hidden: its button sits in the gap, this one under it. */
    besideHiddenColumn: boolean
  }
}

const TOGGLE_LABELS = {
  side: { show: 'workspace.showColumn', hide: 'workspace.hideColumn' },
  preview: { show: 'workspace.showPreview', hide: 'workspace.hidePreview' },
} as const

type ColumnToggle = NonNullable<WorkspaceSeparatorProps['columnToggle']>

/**
 * Where the hide/show button sits on its 8px divider, at the top, level with
 * the panels' headers. While its column shows: centred, shown on hover. While
 * it is hidden, always shown: a hidden last column leaves its divider on the
 * page's right edge, where the group clips anything past it, so the button
 * hangs left; a hidden middle column leaves its divider against the next
 * one, so the button sits in the middle of the gap the two make, clear of
 * either panel's header. That next divider's own button then sits under it.
 */
function togglePosition({
  collapsed,
  atEnd,
  besideHiddenColumn,
}: ColumnToggle) {
  if (collapsed) {
    return atEnd
      ? 'top-3 right-0 opacity-100'
      : 'top-3 left-full -translate-x-1/2 opacity-100'
  }
  const shown = 'opacity-0 group-hover:opacity-100'
  return besideHiddenColumn
    ? `top-10 left-0 -translate-x-1/2 ${shown}`
    : `top-3 left-1/2 -translate-x-1/2 ${shown}`
}

const ICON = { size: 14, strokeWidth: 1.75 } as const

/**
 * The preview's button shows a panel opening or closing on the side the
 * preview sits, so it never reads as a slide arrow. The side column's
 * chevron points the way the column moves: in from the right edge, or out.
 */
function ToggleIcon({ collapsed, atEnd, holds }: ColumnToggle) {
  if (holds === 'preview') {
    if (atEnd)
      return collapsed ? (
        <PanelRightOpen {...ICON} />
      ) : (
        <PanelRightClose {...ICON} />
      )
    return collapsed ? (
      <PanelLeftOpen {...ICON} />
    ) : (
      <PanelLeftClose {...ICON} />
    )
  }
  return collapsed ? <ChevronLeft {...ICON} /> : <ChevronRight {...ICON} />
}

/**
 * The single divider look used everywhere in the app: a slim 8px gutter with a
 * grip that darkens on hover. Both orientations are exactly the same
 * thickness, so a column divider and a row divider read as the same control.
 */
export function WorkspaceSeparator({
  orientation,
  columnToggle,
}: WorkspaceSeparatorProps) {
  const { t } = useTranslation('common')
  const isColumnDivider = orientation === 'horizontal'
  // The button sits on the divider, so pressing it also starts a resize: a
  // press that dragged the divider somewhere must not also hide the column.
  const pressX = useRef<number | null>(null)
  const labels = TOGGLE_LABELS[columnToggle?.holds ?? 'side']
  const toggleLabel = t(columnToggle?.collapsed ? labels.show : labels.hide)

  return (
    <Separator
      className={`group relative hidden shrink-0 items-center justify-center rounded transition-colors hover:bg-hover lg:flex ${
        isColumnDivider
          ? 'w-2 cursor-col-resize'
          : 'h-2 flex-col cursor-row-resize'
      }`}
    >
      {isColumnDivider ? (
        <GripVertical
          size={16}
          className="text-fg-hint transition-colors group-hover:text-fg"
        />
      ) : (
        <GripHorizontal
          size={16}
          className="text-fg-hint transition-colors group-hover:text-fg"
        />
      )}
      {columnToggle ? (
        <button
          type="button"
          onPointerDown={(event) => {
            pressX.current = event.clientX
          }}
          onClick={(event) => {
            const dragged =
              pressX.current !== null &&
              Math.abs(event.clientX - pressX.current) > 4
            pressX.current = null
            if (!dragged) columnToggle.onToggle()
          }}
          aria-label={toggleLabel}
          aria-expanded={!columnToggle.collapsed}
          title={toggleLabel}
          data-testid={
            columnToggle.atEnd
              ? 'workspace-last-column-toggle'
              : 'workspace-preview-column-toggle'
          }
          // Quiet: no box, shown when the divider is hovered (always while
          // the column is hidden, so the way back stays in sight). The grip
          // in the middle stays the divider's drag cue.
          className={`absolute z-20 flex h-6 w-5 cursor-pointer items-center justify-center rounded-md text-fg-hint transition-[opacity,color,background-color] duration-150 hover:bg-hover hover:text-fg focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${togglePosition(columnToggle)}`}
        >
          <ToggleIcon {...columnToggle} />
        </button>
      ) : null}
    </Separator>
  )
}
