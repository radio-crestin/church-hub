import { installBackendDependencies } from './helpers/backend-dependencies'
import { buildAudioProcess } from './helpers/build-audio-process'
import { requireBuiltClient } from './helpers/require-built-client'

/**
 * Runs once, before any worker: installs churchhub-backend's packages here,
 * so two workers never run `npm ci` at once (one wiping node_modules under
 * the other, leaving a half-installed tree every later start fails on),
 * and builds the audio process the servers spawn. With CI set, the client
 * must be built already.
 */
export default function globalSetup() {
  requireBuiltClient()
  installBackendDependencies()
  buildAudioProcess()
}
