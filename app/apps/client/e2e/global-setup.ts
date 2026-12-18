import { installBackendDependencies } from './helpers/backend-dependencies'
import { reapStaleRunDirs } from './helpers/reap-stale-run-dirs'

/**
 * Runs once, before any worker: installs churchhub-backend's packages here,
 * so two workers never run `npm ci` at once (one wiping node_modules under
 * the other, leaving a half-installed tree every later start fails on), and
 * cleans up after earlier runs that were killed mid-way: the processes their
 * specs left on this port block, and their temp folders.
 */
export default function globalSetup() {
  reapStaleRunDirs()
  installBackendDependencies()
}
