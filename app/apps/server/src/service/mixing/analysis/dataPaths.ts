import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { analysisPaths } from './analysisPaths'
import { pythonPackageDir } from './pythonPackageDir'
import { getDatabasePath, getDataDir, getLogsDir } from '../../../utils/paths'

export interface DataEntry {
  name: string
  path: string
  kind: 'dir' | 'file'
  holds: string
  exists: boolean
}

/** Where Church Hub keeps Mixing's data on this PC, and what each place holds. */
export function dataPaths(): {
  dataDir: string
  entries: DataEntry[]
  pythonPackage: string
} {
  const paths = analysisPaths()
  const database = getDatabasePath()
  const entries: Omit<DataEntry, 'exists'>[] = [
    {
      name: 'database',
      path: database,
      kind: 'file',
      holds:
        "The app's SQLite database: Mixing's change log, the agents' memory, sound notes, playbooks and pages (the mixing_* tables), with the rest of Church Hub. Read and change them through the tools (osc_list_changes, *_memory_get, page_list…), never by writing to the file.",
    },
    {
      name: 'mixing',
      path: paths.mixing,
      kind: 'dir',
      holds: "Mixing's files on this PC",
    },
    {
      name: 'practice',
      path: join(dirname(database), 'mixing', 'mock', 'practice.scn'),
      kind: 'file',
      holds:
        "The practice console's scene (an offline X32 with a small band patched in)",
    },
    {
      name: 'python',
      path: paths.python.root,
      kind: 'dir',
      holds:
        "The agents' Python (python_env): venv/, uv, state.json, install.log, server.json (how a script starts Church Hub's MCP server), packages.json (libraries agents added)",
    },
    {
      name: 'rust',
      path: paths.rust.root,
      kind: 'dir',
      holds:
        "The agents' Rust toolchain once one asked for it (rust_env): rustup/, cargo/bin, state.json, install.log",
    },
    {
      name: 'workspaces',
      path: paths.workspaces,
      kind: 'dir',
      holds:
        'consoles/<id>/ and rooms/<id>/ (workspace_get): what outlasts a session, dated under history/<date> <time> <topic>/, and scripts/',
    },
    {
      name: 'room-modes cache',
      path: paths.roomModesCache,
      kind: 'dir',
      holds:
        "The room modes solved for each non-rectangular room model, so a room's acoustics come back at once (the most recent 256 MB are kept; safe to delete)",
    },
    {
      name: 'logs',
      path: getLogsDir(),
      kind: 'dir',
      holds: "The app's and the server's logs",
    },
  ]
  return {
    dataDir: getDataDir(),
    entries: entries.map((entry) => ({
      ...entry,
      exists: existsSync(entry.path),
    })),
    pythonPackage: pythonPackageDir(),
  }
}
