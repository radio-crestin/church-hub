import { mkdirSync, rmSync } from 'node:fs'

import { PARTS_DIR } from './partsDir'
import { installBackendDependencies } from '../../e2e/helpers/backend-dependencies'
import { buildAudioProcess } from '../../e2e/helpers/build-audio-process'
import { CLIENT_DIR } from '../test-run/repoPaths'

/**
 * Clears what an earlier run left, whose reports must never pass for this
 * one's, and makes once what a Playwright run makes in its globalSetup, for
 * all its parts (run-prepared.ts).
 */
export function prepareRun(): void {
  for (const leftover of ['test-results', 'e2e-junit.xml', 'e2e-report.json'])
    rmSync(`${CLIENT_DIR}${leftover}`, { recursive: true, force: true })
  rmSync(PARTS_DIR, { recursive: true, force: true })
  mkdirSync(`${PARTS_DIR}blobs`, { recursive: true })
  installBackendDependencies()
  buildAudioProcess()
}
