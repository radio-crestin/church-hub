import type { ReactNode } from 'react'

/**
 * A single movable, resizable view inside a Workspace.
 *
 * Pages declare their panels once; where each panel *sits* is owned by the
 * operator (and persisted per device), not by the page.
 */
export interface WorkspacePanel {
  /** Stable id — also the localStorage identity of this panel's position. */
  id: string
  /** Human label shown while dragging and in the move handle's tooltip. */
  title: string
  /** Renders the panel body. Called on every render, so keep it cheap. */
  render: () => ReactNode
  /**
   * `false` hides the panel completely (e.g. the operator lacks the permission
   * to see it). Hidden panels keep their stored position for when they return.
   */
  available?: boolean
  /**
   * For a panel its own Close puts away: while it is not on screen (closed, or
   * its column dragged shut), its name as a tab on the workspace's edge where
   * it sits, which opens it again. `null` while it is shown.
   */
  edgeTab?: { tooltip: string; onOpen: () => void } | null
  /** Smallest size this panel may be dragged to, as a CSS size. Default `"10%"`. */
  minSize?: string
  /** Height this panel opens at before the operator resizes it, e.g. `"40%"`. */
  defaultSize?: string
  /**
   * The widest, in pixels, a column of such panels may be (a side panel's
   * list of titles needs no more; the rest of the width goes to the slides).
   * A column holding a panel without one (the slides, the preview) has none.
   */
  maxColumnWidth?: number
  /**
   * Pixels this panel needs while open, in a column of several: laying the
   * column out never gives it less, and the column scrolls rather than squeeze
   * it below. Default 140, a header and a couple of list rows.
   */
  openMinHeight?: number
  /**
   * `true` when the panel's own collapse chevron is closed. The row then
   * shrinks to its header height and gives the space to its neighbours.
   *
   * Declaring this at all — `true` or `false` — is what tells the workspace
   * the panel has a header worth keeping: its row stops at that header when a
   * divider is dragged onto it, instead of disappearing. Mark the header
   * element with `data-panel-header` so it can be measured. A panel that
   * leaves this undefined is hidden outright by the same drag.
   */
  collapsed?: boolean
  /**
   * On a phone laid out as tabs, the panel stays at the top of the screen
   * above the tabs (the preview), instead of being a tab of its own.
   */
  pinned?: boolean
  /** On a phone laid out as tabs, shown after the tab's title (a count). */
  tabBadge?: ReactNode
}

/** One vertical stack of panels. Columns sit side by side, left to right. */
export interface WorkspaceColumn {
  id: string
  panelIds: string[]
}

/** Which panel lives where. Sizes are persisted separately by the panel group. */
export interface WorkspaceLayout {
  columns: WorkspaceColumn[]
}

/**
 * Where a dragged panel lands relative to the panel it was dropped on:
 * `top`/`bottom` reorder inside that panel's column, `left`/`right` split it
 * out into a brand new column beside it.
 */
export type WorkspaceDropEdge = 'top' | 'bottom' | 'left' | 'right'

/** Parsed form of a drop-zone id. */
export interface WorkspaceDropTarget {
  columnId: string
  panelId: string
  edge: WorkspaceDropEdge
}
