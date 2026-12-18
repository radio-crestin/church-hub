import type { ConsoleSetup } from './types'
import { englishText } from '../planText/englishText'

/** A setup's warnings and manual steps in English, for an agent to tell the person (the app shows them in the person's language). */
export function setupNotesInEnglish(setup: ConsoleSetup) {
  return {
    warnings: setup.plan.warnings.map(englishText),
    manualSteps: setup.plan.manualSteps.map(englishText),
  }
}
