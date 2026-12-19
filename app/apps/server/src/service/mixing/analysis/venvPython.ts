import { join } from 'node:path'

/** A venv's interpreter on this OS. */
export const venvPython = (venv: string) =>
  process.platform === 'win32'
    ? join(venv, 'Scripts', 'python.exe')
    : join(venv, 'bin', 'python')
