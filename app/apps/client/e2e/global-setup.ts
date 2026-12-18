import { installBackendDependencies } from './helpers/backend-dependencies'
import { buildAudioProcess } from './helpers/build-audio-process'

/**
 * Runs once, before any worker: installs churchhub-backend's packages here,
 * so two workers never run `npm ci` at once (one wiping node_modules under
 * the other, leaving a half-installed tree every later start fails on),
 * and builds the audio process the servers spawn.
 */
export default function globalSetup() {
  installBackendDependencies()
  buildAudioProcess()
}
