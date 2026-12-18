import { isAbsolute } from 'node:path'

import { agentSearchPath } from '../../agents/cli/agentSearchPath'

/** A program's full path, by name on the search PATH (with PATHEXT on Windows) or as given; null when missing. */
export function resolveProgram(program: string): string | null {
  if (isAbsolute(program)) return Bun.which(program) ?? null
  return Bun.which(program, { PATH: agentSearchPath() }) ?? null
}
