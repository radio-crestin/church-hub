import { randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const RUN_DIR_ENV = 'CHURCH_HUB_E2E_RUN_DIR'

/** Every run folder's name starts so; its runner's pid follows. */
export const RUN_DIR_PREFIX = 'church-hub-e2e-run-'

/**
 * Names this run's one temp folder, once, in the runner (playwright.config.ts
 * calls it): its workers and their servers inherit the name through the
 * environment, so every temp folder the run makes lands in it and a killed
 * run leaves one folder behind, not hundreds.
 */
export function nameE2eRunDir(): void {
  process.env[RUN_DIR_ENV] ??= join(
    tmpdir(),
    `${RUN_DIR_PREFIX}${process.pid}-${randomBytes(4).toString('hex')}`,
  )
}

/** This run's temp folder (made on first use by makeTempDir). */
export function e2eRunDir(): string {
  const dir = process.env[RUN_DIR_ENV]
  if (!dir)
    throw new Error(`${RUN_DIR_ENV} is unset: playwright.config.ts names it`)
  return dir
}
