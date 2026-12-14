import { captureError } from '~/utils/error-handler'
import { demoApi } from './demoApi'

/**
 * Connects the demo's server to the demo mixer (a simulated X32), so
 * Mixing works at once. A mixer that fails is logged and leaves the rest
 * of the demo as it is.
 */
export async function connectDemoMixer(): Promise<void> {
  try {
    await demoApi('/api/mixing/connect', { kind: 'practice' })
  } catch (error) {
    captureError(error, { source: 'startup', component: 'demo-mixer' })
  }
}
