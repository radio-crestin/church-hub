import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { pythonPackageDir } from './pythonPackageDir'

/**
 * Puts the church_hub package on the env's path (a `.pth` in its
 * site-packages), again whenever the app's folder moved (an update, a Linux
 * AppImage mounted elsewhere at every start). The folder goes in as hex, so
 * the line stays ASCII: Python reads `.pth` files in the locale's encoding
 * (cp1252 on Windows), which would garble a profile folder named with ș or ț.
 */
export function linkPythonPackage(purelib: string): void {
  const file = join(purelib, 'church_hub.pth')
  const hex = Buffer.from(pythonPackageDir(), 'utf-8').toString('hex')
  const line = `import sys; sys.path.append(bytes.fromhex('${hex}').decode('utf-8'))\n`
  if (!existsSync(purelib)) return
  if (existsSync(file) && readFileSync(file, 'utf-8') === line) return
  writeFileSync(file, line)
}
