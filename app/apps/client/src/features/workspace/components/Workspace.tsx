import {
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  MeasuringStrategy,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { snapCenterToCursor } from '@dnd-kit/modifiers'
import { GripHorizontal } from 'lucide-react'
import {
  Fragment,
  type RefObject,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Group,
  Panel,
  useDefaultLayout,
  useGroupRef,
} from 'react-resizable-panels'

import { isWebApp } from '~/config'
import { isDemoPage } from '~/features/demo/demoPaths'
import { WorkspaceColumnView } from './WorkspaceColumnView'
import { WorkspaceEditToolbar } from './WorkspaceEditToolbar'
import { WorkspaceSectionBar } from './WorkspaceSectionBar'
import { WorkspaceSeparator } from './WorkspaceSeparator'
import { WorkspaceTabs } from './WorkspaceTabs'
import {
  useCollapsedColumns,
  type WorkspaceControl,
} from '../hooks/useCollapsedColumns'
import { useHideShutSections } from '../hooks/useHideShutSections'
import {
  COLUMN_MIN_PERCENT,
  useLastColumnToggle,
} from '../hooks/useLastColumnToggle'
import { usePreviewColumnToggle } from '../hooks/usePreviewColumnToggle'
import { useShutColumns } from '../hooks/useShutColumns'
import { useWorkspaceEditing } from '../hooks/useWorkspaceEditing'
import { useWorkspaceLayout } from '../hooks/useWorkspaceLayout'
import { columnMaxWidth } from '../service/columnMaxWidth'
import { defaultSizesOf } from '../service/defaultSizesOf'
import { moveWorkspacePanel } from '../service/moveWorkspacePanel'
import { pointerWithinNow } from '../service/pointerWithinNow'
import { sectionsInBarOrder } from '../service/sectionsInBarOrder'
import { sizesWithColumnHidden } from '../service/sizesWithColumnHidden'
import { parseDropZoneId } from '../service/workspaceDropZoneId'
import { sizesStorageKey } from '../service/workspaceStorage'
import type {
  WorkspaceColumn,
  WorkspaceDropTarget,
  WorkspaceLayout,
  WorkspacePanel,
} from '../types'

/** The narrowest a column of sections may be dragged to, in pixels: a list's titles stay readable. */
const SECTIONS_MIN_WIDTH = 220

interface WorkspaceProps {
  /** Namespaces this workspace's persisted arrangement and sizes. */
  id: string
  panels: WorkspacePanel[]
  /** Where panels sit until the operator moves them. */
  defaultLayout: WorkspaceLayout
  /**
   * Width each default column opens at, e.g. `['30%', '40%', '30%']`; while
   * one has nothing to show, the others share the width. Or worked out from those columns, for a page whose
   * panels come and go and can be moved between them.
   */
  defaultColumnSizes?: string[] | ((columns: WorkspaceColumn[]) => string[])
  /**
   * The panel showing the slide (the page's preview). Its column gets a
   * hide/show button on the divider before it, like the last column's, and
   * on the web app it opens hidden, its width shared by the columns beside
   * it, until the operator shows it (a choice the stored sizes keep).
   */
  previewPanelId?: string
  /**
   * `true` on small screens: panels stack in their default order, with no
   * resizing and no dragging. The stored desktop arrangement is left untouched.
   */
  stacked: boolean
  /**
   * When stacked, show the panels as tabs under the `pinned` ones instead of
   * one long column (see WorkspaceTabs).
   */
  stackedAsTabs?: boolean
  /**
   * The open tab when stacked as tabs, for a page that switches it itself
   * (a verse picked from Istoric opens the Bible tab). Left out, the tabs
   * keep their own.
   */
  activeTab?: string
  onActiveTabChange?: (id: string) => void
  /**
   * Told which panels sit in a column dragged shut from its divider, so the
   * page's own show/hide buttons can say they are hidden.
   */
  onHiddenPanelsChange?: (panelIds: string[]) => void
  /** Lets the page bring back a panel whose column is shut (`showPanel`). */
  controlRef?: RefObject<WorkspaceControl | null>
  className?: string
}

/**
 * A page's resizable, rearrangeable panel area.
 *
 * Panels can be dragged by the handle near their top edge and dropped above or
 * below any other panel to reorder, or onto a panel's left/right edge to split
 * off a new column — so the same set of views can be laid out as three columns,
 * as a column with something stacked under the preview, or any mix of the two.
 * Both the arrangement and every panel size are persisted per device.
 *
 * While a drag is running the page shows the arrangement it *would* have: the
 * other panels flow into their new places straight away and the dragged panel's
 * slot is drawn as an outline, so dropping holds no surprises. The "Edit
 * layout" action in the page's menu is what puts the handles on the panels at
 * all: outside that mode the page has no move affordance, so an ordinary hover
 * can never start a rearrangement the operator did not ask for.
 *
 * On a page with sections, a slim bar at the right edge shows and hides each
 * of them (WorkspaceSectionBar).
 */
export function Workspace({
  id,
  panels,
  defaultLayout,
  defaultColumnSizes: defaultColumnSizesOf,
  previewPanelId,
  stacked,
  stackedAsTabs = false,
  activeTab,
  onActiveTabChange,
  onHiddenPanelsChange,
  controlRef,
  className = '',
}: WorkspaceProps) {
  const available = panels.filter((panel) => panel.available !== false)
  const availableIds = available.map((panel) => panel.id)
  // A hidden section keeps its slot in the arrangement and is not rendered.
  const panelsById = new Map(
    available
      .filter(({ section }) => stacked || !section || section.isShown)
      .map((panel) => [panel.id, panel]),
  )

  const { layout, movePanel, resetLayout, isCustomised } = useWorkspaceLayout(
    id,
    defaultLayout,
    availableIds,
  )
  const { editing, setEditing } = useWorkspaceEditing(id)
  const [draggingPanelId, setDraggingPanelId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<WorkspaceDropTarget | null>(null)

  // Editing is a mode you are in for a moment: leaving the page ends it, so
  // coming back never lands in a mode the operator has forgotten about.
  useEffect(() => () => setEditing(false), [setEditing])

  // What the arrangement would be if the drag ended here. Rendering this rather
  // than the committed layout is what makes the panels flow in real time.
  const previewLayout =
    draggingPanelId && dropTarget
      ? moveWorkspacePanel(layout, draggingPanelId, dropTarget)
      : layout

  // Panels the page cannot offer right now (a missing permission, a
  // desktop-only panel on a narrow window) and hidden sections keep their
  // stored slot but are not rendered, and a column left with nothing to show
  // takes up no space.
  const columns = previewLayout.columns
    .map((column) => ({
      id: column.id,
      panelIds: column.panelIds.filter((panelId) => panelsById.has(panelId)),
    }))
    .filter((column) => column.panelIds.length > 0)

  const defaultColumnSizes =
    typeof defaultColumnSizesOf === 'function'
      ? defaultColumnSizesOf(columns)
      : defaultColumnSizesOf &&
        defaultSizesOf(columns, defaultLayout, defaultColumnSizesOf)

  const isHidingShut = useHideShutSections(id, columns, panelsById, stacked)

  const columnKey = columns.map((column) => column.id).join('|')
  const columnIds = useMemo(
    () => (columnKey === '' ? [] : columnKey.split('|')),
    [columnKey],
  )
  const { defaultLayout: columnSizes, onLayoutChanged } = useDefaultLayout({
    id: sizesStorageKey(id, 'columns'),
    panelIds: columnIds,
    storage: typeof window === 'undefined' ? undefined : window.localStorage,
  })

  // The last column (the side panels on most pages) and the preview's can be
  // hidden and brought back from the divider before them, not only by
  // dragging that divider home. A preview in the first column has no divider
  // before it, so it gets neither the button nor the hidden start.
  const lastIndex = columns.length - 1
  const previewIndex = previewPanelId
    ? columns.findIndex((column) => column.panelIds.includes(previewPanelId))
    : -1
  // The landing's demo keeps its preview: the landing shows a picture of
  // the page it opens on until it is up (docs/landing-demo.md).
  const previewStartsHidden = isWebApp && !isDemoPage() && previewIndex > 0
  const columnDefaultSizes =
    previewStartsHidden && defaultColumnSizes
      ? sizesWithColumnHidden(defaultColumnSizes, previewIndex)
      : defaultColumnSizes
  const groupRef = useGroupRef()
  const lastColumn = useLastColumnToggle(defaultColumnSizes?.[lastIndex])
  const previewColumn = usePreviewColumnToggle(
    groupRef,
    previewIndex > 0 && previewIndex < lastIndex
      ? columns[previewIndex].id
      : undefined,
    Number.parseFloat(defaultColumnSizes?.[previewIndex] ?? '40%'),
  )

  const ownControl = useRef<WorkspaceControl>({ showPanel: () => {} })
  const { asSeen, setShutIds } = useShutColumns(ownControl, available)
  const reportHiddenPanels = useCallback(
    (panelIds: string[]) => {
      setShutIds(panelIds)
      onHiddenPanelsChange?.(panelIds)
    },
    [onHiddenPanelsChange, setShutIds],
  )
  const collapsedColumns = useCollapsedColumns(
    groupRef,
    columns,
    defaultColumnSizes,
    reportHiddenPanels,
  )
  ownControl.current.showPanel = collapsedColumns.showPanel
  useImperativeHandle(
    controlRef,
    () => ({ showPanel: collapsedColumns.showPanel }),
    [collapsedColumns.showPanel],
  )

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  )

  if (stacked && stackedAsTabs) {
    return (
      <WorkspaceTabs
        panels={available}
        activeTab={activeTab}
        onActiveTabChange={onActiveTabChange}
        className={className}
      />
    )
  }

  if (stacked) {
    return (
      <div className={`flex flex-col gap-3 ${className}`}>
        {/* Panels are written to fill a desktop slot (`h-full`, `flex-1
            min-h-0`), and a stack the page gives a fixed height would size
            them by it: one filling the whole stack, the rest squeezed until
            they clip. A slot that neither shrinks nor has a height of its own
            leaves each panel at the height its content needs, and the page
            scrolls instead. */}
        {available.map((panel) => (
          <div
            key={panel.id}
            data-testid={`workspace-panel-${panel.id}`}
            className="min-w-0 shrink-0"
          >
            {panel.render()}
          </div>
        ))}
      </div>
    )
  }

  const handleDragStart = (event: DragStartEvent) => {
    setDraggingPanelId(String(event.active.id))
    setDropTarget(null)
  }

  /**
   * Reflowing the page moves the drop zones out from under the pointer — most
   * of all the one just used, which the dragged panel's outline now covers. So
   * a pointer over nothing keeps the last real target instead of snapping the
   * preview back, which would flicker between two arrangements forever.
   */
  const handleDragOver = (event: DragOverEvent) => {
    const overId = event.over?.id
    if (overId === undefined) return
    const target = parseDropZoneId(String(overId))
    if (target && target.panelId !== String(event.active.id)) {
      setDropTarget(target)
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const overId = event.over?.id
    const target =
      (overId === undefined ? null : parseDropZoneId(String(overId))) ??
      dropTarget
    // The preview already showed this move; committing it is what makes it
    // survive the drop and the next reload.
    if (target) movePanel(String(event.active.id), target)
    setDraggingPanelId(null)
    setDropTarget(null)
  }

  const handleDragCancel = () => {
    setDraggingPanelId(null)
    setDropTarget(null)
  }

  const sectionGroups = sectionsInBarOrder(defaultLayout, available.map(asSeen))
  const group = (
    <Group
      // A new workspace id is a different arrangement: its columns and stored
      // sizes are mounted afresh rather than resized from the previous one's.
      key={id}
      id={`${id}-columns`}
      groupRef={groupRef}
      orientation="horizontal"
      className="min-h-0 min-w-0 flex-1"
      defaultLayout={isHidingShut ? undefined : columnSizes}
      onLayoutChanged={(sizes, meta) => {
        onLayoutChanged(sizes, meta)
        collapsedColumns.report(sizes)
      }}
    >
      {columns.map((column, index) => {
        const isLastColumn = index > 0 && index === lastIndex
        const isPreviewColumn = index > 0 && index === previewIndex
        // The bar hides these, a section at a time.
        const isOfSections = column.panelIds.every(
          (panelId) => panelsById.get(panelId)?.section,
        )
        const toggle = isLastColumn ? lastColumn : previewColumn
        return (
          <Fragment key={column.id}>
            {index > 0 ? (
              <WorkspaceSeparator
                orientation="horizontal"
                columnToggle={
                  (isLastColumn && !isOfSections) || isPreviewColumn
                    ? {
                        collapsed: toggle.collapsed,
                        onToggle: toggle.toggle,
                        holds: isPreviewColumn ? 'preview' : 'side',
                        atEnd: isLastColumn,
                        besideHiddenColumn:
                          index - 1 === previewIndex && previewColumn.collapsed,
                      }
                    : undefined
                }
              />
            ) : null}
            <Panel
              id={column.id}
              className="min-h-0 min-w-0"
              collapsible={!isOfSections}
              collapsedSize="0%"
              minSize={
                isOfSections ? SECTIONS_MIN_WIDTH : `${COLUMN_MIN_PERCENT}%`
              }
              maxSize={columnMaxWidth(column.panelIds, panelsById)}
              defaultSize={columnDefaultSizes?.[index]}
              panelRef={isLastColumn ? lastColumn.panelRef : undefined}
              onResize={
                isLastColumn || isPreviewColumn ? toggle.onResize : undefined
              }
            >
              <WorkspaceColumnView
                workspaceId={id}
                column={column}
                panelsById={panelsById}
                draggingPanelId={draggingPanelId}
                editing={editing}
              />
            </Panel>
          </Fragment>
        )
      })}
    </Group>
  )

  const content =
    sectionGroups.length > 0 ? (
      <div className="flex min-h-0 min-w-0 flex-1 gap-2">
        {group}
        <WorkspaceSectionBar workspaceId={id} groups={sectionGroups} />
      </div>
    ) : (
      group
    )

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithinNow}
      // The preview moves the panels as the pointer travels, so the drop zones
      // have to be re-measured while dragging or they would answer for where
      // the panels used to be.
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className={`flex min-h-0 min-w-0 flex-col gap-2 ${className}`}>
        {editing && (
          <WorkspaceEditToolbar
            isCustomised={isCustomised}
            onReset={resetLayout}
            onDone={() => setEditing(false)}
          />
        )}
        {content}
      </div>

      {/* The panel being carried is a small label under the pointer — the slot
          it would land in is already drawn in place, so this only has to say
          *what* is being moved. */}
      <DragOverlay dropAnimation={null} modifiers={[snapCenterToCursor]}>
        {draggingPanelId ? (
          <div className="pointer-events-none inline-flex items-center gap-2 rounded-[10px] border border-line bg-panel px-3 py-2 text-sm font-medium text-fg shadow-popover">
            <GripHorizontal
              size={14}
              strokeWidth={1.75}
              className="text-fg-label"
            />
            {panelsById.get(draggingPanelId)?.title}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
