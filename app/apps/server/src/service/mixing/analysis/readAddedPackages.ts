import { existsSync, readFileSync } from 'node:fs'

import { analysisPaths } from './analysisPaths'
import type { AddedPackage } from './types'
import { validPackageSpec } from './validPackageSpec'

/** The libraries agents added (python_install), kept when the env is removed. */
export function readAddedPackages(): AddedPackage[] {
  const file = analysisPaths().python.packages
  if (!existsSync(file)) return []
  const list = JSON.parse(readFileSync(file, 'utf-8')) as AddedPackage[]
  return list.filter((p) => validPackageSpec(p.spec))
}
