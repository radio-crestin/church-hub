import { obsConnectTool } from './obsConnect'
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

/** OBS camera sync: line every camera's picture up with the mixer audio, on Livestream's OBS connection. */
export const obsTools = [
  obsConnectTool,
  obsStatusTool,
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
