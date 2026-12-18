import { oscBackupCreateTool } from './oscBackupCreate'
import { oscBackupDeleteTool } from './oscBackupDelete'
import { oscBackupDiffTool } from './oscBackupDiff'
import { oscBackupExportTool } from './oscBackupExport'
import { oscBackupFilesTool } from './oscBackupFiles'
import { oscBackupImportTool } from './oscBackupImport'
import { oscBackupListTool } from './oscBackupList'
import { oscBackupRestoreTool } from './oscBackupRestore'
import { oscBackupUpdateTool } from './oscBackupUpdate'
import { oscExportSnapshotTool } from './oscExportSnapshot'
import { oscImportSnapshotTool } from './oscImportSnapshot'
import { oscPushSnapshotTool } from './oscPushSnapshot'
import { oscRestoreSnapshotTool } from './oscRestoreSnapshot'
import { oscTakeSnapshotTool } from './oscTakeSnapshot'

/** Snapshots and console backups as agent tools, each over the scenes service (README: "AI Mixing tools"). */
export const scenesTools = [
  oscTakeSnapshotTool,
  oscRestoreSnapshotTool,
  oscPushSnapshotTool,
  oscExportSnapshotTool,
  oscImportSnapshotTool,
  oscBackupCreateTool,
  oscBackupListTool,
  oscBackupUpdateTool,
  oscBackupDeleteTool,
  oscBackupDiffTool,
  oscBackupRestoreTool,
  oscBackupExportTool,
  oscBackupImportTool,
  oscBackupFilesTool,
] as const
