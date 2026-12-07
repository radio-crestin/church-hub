import type { BootStep } from '~/features/browser-server'
import { updateLoadingMessage } from '~/features/startup/loadingScreen'
import {
  type StartupStepKey,
  startupStepText,
} from '~/features/startup/startupText'

/** What each first-start step of the browser server shows. */
const STEP_TEXT: Record<BootStep, StartupStepKey> = {
  download: 'download',
  seed: 'database',
  sync: 'sync',
  search: 'search',
  save: 'save',
}

/** Shows a first-start step of the browser server on the loading screen. */
export function showBootStep(step: BootStep): void {
  updateLoadingMessage(startupStepText(STEP_TEXT[step]))
}
