import { createHash, randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'

import { MEMORY_DISK } from './memory-disk'

const RUN_DIR_ENV = 'CHURCH_HUB_E2E_RUN_DIR'

/** Every run folder's name starts so; its runner's pid follows. */
export const RUN_DIR_PREFIX = 'church-hub-e2e-run-'

/**
 * Names this run's one temp folder, once, in the runner (playwright.config.ts
 * calls it): its workers and their servers inherit the name through the
 * environment, so every temp folder the run makes lands in it and a killed
 * run leaves one folder behind, not hundreds. The name ends in a mark of the
 * temp folder and the first port: whatever else has the same one is an earlier
 * run of ours. Not of the checkout: `sf test` runs in a new copy each time,
 * while a task keeps its temp folder.
 */
export function nameE2eRunDir(firstPort: number): void {
  process.env[RUN_DIR_ENV] ??= join(
    tmpdir(),
    `${RUN_DIR_PREFIX}${process.pid}-${randomBytes(4).toString('hex')}-${ownerMark(firstPort)}`,
  )
}

function ownerMark(firstPort: number): string {
  return createHash('sha256')
    .update(`${tmpdir()} ${firstPort}`)
    .digest('hex')
    .slice(0, 12)
}

/** This run's temp folder (made on first use by makeTempDir). */
export function e2eRunDir(): string {
  const dir = process.env[RUN_DIR_ENV]
  if (!dir)
    throw new Error(`${RUN_DIR_ENV} is unset: playwright.config.ts names it`)
  return dir
}

/** Its other half, of the same name, for what is kept in memory (memory-disk.ts). */
export function e2eMemoryRunDir(): string {
  return join(MEMORY_DISK, basename(e2eRunDir()))
}

/** Whether a run folder is of this temp folder and first port: this run's, or an earlier one's. */
export function isOwnRunDir(name: string): boolean {
  return name.split('-').at(-1) === basename(e2eRunDir()).split('-').at(-1)
}
