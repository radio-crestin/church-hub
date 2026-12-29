/**
 * The agents' analysis environment on this PC: Python (uv, a venv with the
 * libraries in apps/server/python/libraries.json, within the versions its
 * constraints.txt allows, and the church_hub package),
 * Rust (rustup), each installed only once a person allowed it (Settings ›
 * Mixing › Listening and analysis), and a workspace folder per console and room.
 */
export { dataPaths } from './dataPaths'
export { newHistoryDir } from './newHistoryDir'
export { readAnalysisSettings } from './readAnalysisSettings'
export { resolveWorkspace } from './resolveWorkspace'
export { startAnalysis } from './startAnalysis'
export type {
  AnalysisSettings,
  PythonState,
  RustState,
  Workspace,
  WorkspaceKind,
} from './types'
export { writeServerCommand } from './writeServerCommand'
