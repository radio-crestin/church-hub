import { join } from 'node:path'

import { getDataDir } from '../../../utils/paths'

/**
 * Where the agents' analysis environment lives, under the app's data folder
 * (an e2e server's own, beside its database: CHURCH_HUB_TEST_ANALYSIS_DIR).
 */
export function analysisPaths() {
  const mixing =
    process.env.CHURCH_HUB_TEST_ANALYSIS_DIR ?? join(getDataDir(), 'mixing')
  const python = join(mixing, 'python')
  const rust = join(mixing, 'rust')
  return {
    mixing,
    workspaces: join(mixing, 'workspaces'),
    /** The audio process's room-mode solutions (it keeps the most recent 256 MB). */
    roomModesCache: join(mixing, 'cache', 'room-modes'),
    python: {
      root: python,
      venv: join(python, 'venv'),
      uvDir: join(python, 'uv'),
      /** The CPythons uv downloads, one of which the venv runs on. */
      interpreters: join(python, 'pythons'),
      state: join(python, 'state.json'),
      lock: join(python, 'install.lock'),
      log: join(python, 'install.log'),
      server: join(python, 'server.json'),
      packages: join(python, 'packages.json'),
    },
    rust: {
      root: rust,
      rustupHome: join(rust, 'rustup'),
      cargoHome: join(rust, 'cargo'),
      bin: join(rust, 'cargo', 'bin'),
      state: join(rust, 'state.json'),
      log: join(rust, 'install.log'),
      download: join(rust, 'download'),
    },
  }
}
