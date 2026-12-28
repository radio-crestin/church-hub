export { Workspace } from './components/Workspace'
export type { WorkspaceControl } from './hooks/useCollapsedColumns'
export { useDefaultLayoutMigration } from './hooks/useDefaultLayoutMigration'
export { useEditLayoutAction } from './hooks/useEditLayoutAction'
export { useUntouchedColumnMigration } from './hooks/useUntouchedColumnMigration'
export { useWorkspaceEditing } from './hooks/useWorkspaceEditing'
export { useWorkspaceLayout } from './hooks/useWorkspaceLayout'
export { clearWorkspaceLayout } from './service/workspaceStorage'
export { SIDE_PANEL_MAX_WIDTH } from './sidePanelMaxWidth'
export type {
  WorkspaceColumn,
  WorkspaceDropEdge,
  WorkspaceDropTarget,
  WorkspaceLayout,
  WorkspacePanel,
} from './types'
