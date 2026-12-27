import { signInOnEveryServer } from './auth.setup'
import { installBackendDependencies } from './helpers/backend-dependencies'
import { buildAudioProcess } from './helpers/build-audio-process'
import { reapStaleRunDirs } from './helpers/reap-stale-run-dirs'
import { requireBuiltClient } from './helpers/require-built-client'

/**
 * Runs once, before any worker: installs churchhub-backend's packages here,
 * so two workers never run `npm ci` at once (one wiping node_modules under
 * the other, leaving a half-installed tree every later start fails on),
 * cleans up after earlier runs that were killed mid-way (the processes their
 * specs left on this port block, and their temp folders), and builds the
 * audio process the servers spawn. With CI set, the client must be built
 * already. Then it signs in on every server, which Playwright has started by
 * now (each spec starts its own backend and audio process, later).
 */
export default async function globalSetup() {
  requireBuiltClient()
  reapStaleRunDirs()
  installBackendDependencies()
  buildAudioProcess()
  await signInOnEveryServer()
}
