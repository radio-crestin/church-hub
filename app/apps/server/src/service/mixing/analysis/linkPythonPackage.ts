import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { pythonPackageDir } from './pythonPackageDir'

/**
 * Puts the church_hub package on the env's path (a `.pth` in its
 * site-packages), again whenever the app's folder moved (an update, a Linux
 * AppImage mounted elsewhere at every start).
 */
export function linkPythonPackage(purelib: string): void {
  const file = join(purelib, 'church_hub.pth')
  const line = `${pythonPackageDir()}\n`
  if (!existsSync(purelib)) return
  if (existsSync(file) && readFileSync(file, 'utf-8') === line) return
  writeFileSync(file, line)
}
