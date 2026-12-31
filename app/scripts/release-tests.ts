/**
 * A release's tests, the short set it needs to be published as a pre-release:
 * lint, types, the build (the pages, and the server compiled and started as
 * churches get it), and the tests of what the release changed against main:
 * the specs and kept unit tests test:affected picks, and the Rust tests when
 * the Rust code changed. Every test the project has is full-tests.ts, by hand,
 * and GitHub's full tests, which a version needs before churches are offered it.
 *
 * Usage: bun app/scripts/release-tests.ts (the root package.json's test:release)
 */
import {
  COMPILED_SERVER,
  CRATE_TESTS,
  DESKTOP_SHELL_TESTS,
  LINT_AND_TYPES,
  LIVE_SOUND_BUILD,
  LIVE_SOUND_TESTS,
} from './release-checks/checks'
import { installDependencies } from './release-checks/installDependencies'
import { runBesideSuite } from './release-checks/runBesideSuite'
import { requireProjectBun } from './requireProjectBun'
import { changedFiles } from '../apps/client/scripts/test-run/changedFiles'

requireProjectBun()
await installDependencies()

// Always against main, whatever the test queue compares a task with.
delete process.env.SF_CHANGED_FILES
const changed = changedFiles(undefined)
const changes = (folder: string) =>
  changed.some((file) => file.startsWith(folder))

const crates = changes('app/tauri/crates/')
const passed = await runBesideSuite(
  ['bun', 'run', 'test:affected'],
  [
    ...LINT_AND_TYPES,
    ...(crates ? [CRATE_TESTS, LIVE_SOUND_BUILD] : []),
    ...(changes('app/tauri/') ? [DESKTOP_SHELL_TESTS] : []),
  ],
  [...(crates ? [LIVE_SOUND_TESTS] : []), ...COMPILED_SERVER],
)
process.exit(passed ? 0 : 1)
