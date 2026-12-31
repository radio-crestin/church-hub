/**
 * Every check and test the project has, in one command, all at once: what
 * opens no browser (lint, types, the tests of the Rust crates and of the
 * desktop shell), beside app's own test:full (the kept unit tests and the
 * whole e2e suite), then the tests of live sound, alone. Run by hand: a
 * release's own tests are the shorter release-tests.ts.
 *
 * Usage: bun app/scripts/full-tests.ts (the root package.json's test:full)
 */
import {
  CRATE_TESTS,
  DESKTOP_SHELL_TESTS,
  LINT_AND_TYPES,
  LIVE_SOUND_BUILD,
  LIVE_SOUND_TESTS,
} from './release-checks/checks'
import { installDependencies } from './release-checks/installDependencies'
import { runBesideSuite } from './release-checks/runBesideSuite'
import { requireProjectBun } from './requireProjectBun'

requireProjectBun()
await installDependencies()

const passed = await runBesideSuite(
  ['bun', 'run', 'test:full'],
  [...LINT_AND_TYPES, CRATE_TESTS, LIVE_SOUND_BUILD, DESKTOP_SHELL_TESTS],
  [LIVE_SOUND_TESTS],
)
process.exit(passed ? 0 : 1)
