import { consoleInitialiseTool } from './consoleInitialise'
import { consoleSnapshotDeleteTool } from './consoleSnapshotDelete'
import { consoleSnapshotLoadTool } from './consoleSnapshotLoad'
import { consoleSnapshotRenameTool } from './consoleSnapshotRename'
import { consoleSnapshotSaveTool } from './consoleSnapshotSave'
import { consoleSnapshotScopeTool } from './consoleSnapshotScope'
import { consoleSnapshotsListTool } from './consoleSnapshotsList'

/** The X Air's own snapshot slots (X AIR Edit's Snapshots window) and its Initialize, as agent tools. */
export const consoleSnapshotTools = [
  consoleSnapshotsListTool,
  consoleSnapshotLoadTool,
  consoleSnapshotSaveTool,
  consoleSnapshotRenameTool,
  consoleSnapshotScopeTool,
  consoleSnapshotDeleteTool,
  consoleInitialiseTool,
]
