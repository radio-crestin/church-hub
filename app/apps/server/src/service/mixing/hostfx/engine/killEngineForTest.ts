import { killFakeEngine } from './fakeEngine'
import { engineExited } from './recoverEngine'
import { resetHostFxMeters } from '../meters/syncHostFxMeters'

/**
 * Test servers only: the fake engine's audio process dies (its slots gone,
 * the next `failRestarts` tries to run one refused), and the server hears it
 * stop as it hears the real one (`process.exited`).
 */
export function killEngineForTest(failRestarts: number): void {
  if (process.env.CHURCH_HUB_TEST_FAKE_AUDIO !== 'true')
    throw new Error('Only the fake audio engine is killed for a test')
  killFakeEngine(failRestarts)
  resetHostFxMeters()
  engineExited()
}
