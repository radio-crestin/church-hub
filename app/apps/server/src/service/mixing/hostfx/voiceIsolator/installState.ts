import type { PlanText } from '../../planText/planText'

/** The voice isolator's download while it runs, and why the last one failed (`said`: in the app's words, when known). */
export const installState: {
  running: Promise<void> | null
  error: string | null
  said: PlanText | null
} = { running: null, error: null, said: null }
