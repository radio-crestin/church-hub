import { appDataBackupExportTool } from './appDataBackupExport'
import { appDataBackupFilesTool } from './appDataBackupFiles'
import { appDataBackupImportTool } from './appDataBackupImport'
import { appDataBackupRestoreTool } from './appDataBackupRestore'
import { appDataBackupSettingsTool } from './appDataBackupSettings'
import { appDataNoticeDismissTool } from './appDataNoticeDismiss'
import { dataBackupCreateTool } from './dataBackupCreate'
import { dataBackupListTool } from './dataBackupList'

/** AI Mixing's app-data backup tools, mapped onto Church Hub's own backups (`service/backup`): no second backup system. */
export const appDataTools = [
  dataBackupCreateTool,
  dataBackupListTool,
  appDataBackupExportTool,
  appDataBackupFilesTool,
  appDataBackupImportTool,
  appDataBackupRestoreTool,
  appDataBackupSettingsTool,
  appDataNoticeDismissTool,
] as const
