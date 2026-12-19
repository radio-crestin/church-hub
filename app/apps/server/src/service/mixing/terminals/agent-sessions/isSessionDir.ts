import { basename, dirname, resolve } from 'node:path'

import { sessionsDir } from './sessionsDir'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Whether `dir` is a session folder (`<sessions dir>/<uuid>`), the only kind that is ever removed. */
export function isSessionDir(dir: string, root = sessionsDir()): boolean {
  const full = resolve(dir)
  return dirname(full) === resolve(root) && UUID.test(basename(full))
}
