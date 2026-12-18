import { isSyncTestRunning } from './isSyncTestRunning'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { mixingLogger } from '../../logger'
import { obsRequester } from '../obsRequester'

/**
 * A test let go of OBS: Church Hub takes OBS's program scene again (it kept
 * its own while the test held OBS), and its pages, schedule triggers and the
 * mix follow it. Each of them ignores a scene it already has.
 */
export async function announceProgramScene(): Promise<void> {
  if (isSyncTestRunning() || !obsConnection.isConnected()) return
  try {
    const { currentProgramSceneName } = await obsRequester().request<{
      currentProgramSceneName: string
    }>('GetCurrentProgramScene')
    obsConnection.setCurrentScene(currentProgramSceneName)
  } catch (error) {
    mixingLogger.warn('Could not read OBS’s scene after a sync test', {
      error: String(error),
    })
  }
}
