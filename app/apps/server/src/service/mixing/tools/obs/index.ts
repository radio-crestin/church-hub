import { obsConnectTool } from './obsConnect'
import { obsSoundTool } from './obsSound'
import { obsSoundPutBackTool } from './obsSoundPutBack'
import { obsSoundSetTool } from './obsSoundSet'
import { obsStatusTool } from './obsStatus'
import { obsSyncApplyTool } from './obsSyncApply'
import { obsSyncCancelTool } from './obsSyncCancel'
import { obsSyncProfileApplyTool } from './obsSyncProfileApply'
import { obsSyncProfileDeleteTool } from './obsSyncProfileDelete'
import { obsSyncProfileListTool } from './obsSyncProfileList'
import { obsSyncProfileSaveTool } from './obsSyncProfileSave'
import { obsSyncSignalTool } from './obsSyncSignal'
import { obsSyncStartTool } from './obsSyncStart'
import { obsSyncStatusTool } from './obsSyncStatus'
import { obsSyncUndoTool } from './obsSyncUndo'

/**
 * OBS on Livestream's connection: camera sync (every camera's picture lined up with the mixer audio), and whose sound
 * it plays.
 */
export const obsTools = [
  obsConnectTool,
  obsStatusTool,
  obsSoundTool,
  obsSoundSetTool,
  obsSoundPutBackTool,
  obsSyncStartTool,
  obsSyncStatusTool,
  obsSyncSignalTool,
  obsSyncCancelTool,
  obsSyncApplyTool,
  obsSyncUndoTool,
  obsSyncProfileListTool,
  obsSyncProfileSaveTool,
  obsSyncProfileApplyTool,
  obsSyncProfileDeleteTool,
] as const
