import type { BootStep } from '~/features/browser-server'
import {
  showLoadingProgress,
  updateLoadingMessage,
} from '~/features/startup/loadingScreen'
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

/** The steps in the order they come; a start skips the ones it needs not. */
const STEP_ORDER: BootStep[] = ['download', 'seed', 'sync', 'search', 'save']

/**
 * Shows a first-start step of the browser server on the loading screen,
 * and how far along it is: the bar fills by step, short of full until the
 * app shows.
 */
export function showBootStep(step: BootStep): void {
  updateLoadingMessage(startupStepText(STEP_TEXT[step]))
  showLoadingProgress((STEP_ORDER.indexOf(step) + 1) / (STEP_ORDER.length + 1))
}
