import { join } from 'node:path'

import { getDataDir } from '../../../../utils/paths'

/** Where agent sessions get their folders: `<data>/mixing/agent-sessions` (AI Mixing's sessions_dir). */
export function sessionsDir(): string {
  return join(getDataDir(), 'mixing', 'agent-sessions')
}
