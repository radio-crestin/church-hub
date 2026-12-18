import { appPythonRemoveTool } from './appPythonRemove'
import { appPythonSettingsTool } from './appPythonSettings'
import { dataPathsTool } from './dataPaths'
import { pythonEnvTool } from './pythonEnv'
import { pythonInstallTool } from './pythonInstall'
import { pythonUninstallTool } from './pythonUninstall'
import { rustEnvTool } from './rustEnv'
import { workspaceGetTool } from './workspaceGet'
import { workspaceOpenTool } from './workspaceOpen'

/** The agents' analysis environment: Python, Rust, workspaces and where the data is. */
export const analysisTools = [
  pythonEnvTool,
  pythonInstallTool,
  pythonUninstallTool,
  appPythonSettingsTool,
  appPythonRemoveTool,
  rustEnvTool,
  workspaceGetTool,
  workspaceOpenTool,
  dataPathsTool,
] as const
