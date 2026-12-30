import { getOBSConfig } from './config'
import { obsConnection } from './websocket-client'
import {
  broadcastOBSConnectionStatus,
  broadcastOBSCurrentScene,
  broadcastOBSScenesChanged,
  broadcastOBSStreamingStatus,
  setOBSStatusProvider,
} from '../../../websocket'
import { automationsChanged } from '../../automations/automationsChanged'
import { followObsScene } from '../../automations/mixer/startMixerAutomations'
import { followBroadcastScene } from '../../mixing/broadcast/follow/sceneFollow'
import { syncObsFeeds } from '../../mixing/broadcast/output/obsFeedInputs'
import { mixingLogger } from '../../mixing/logger'
import { emitMixingEvent } from '../../mixing/mixingEvents'
import { noteInputsOpened } from '../../mixing/obs/hold/inputOpened'
import { watchSounds } from '../../mixing/obs/hold/watchSounds'
import { obsRequester } from '../../mixing/obs/obsRequester'
import { abandonSyncTest } from '../../mixing/obs/run/abandonSyncTest'
import { isSyncTestRunning } from '../../mixing/obs/run/isSyncTestRunning'
import { recoverSyncTest } from '../../mixing/obs/run/recoverSyncTest'
import { SYNC_SCENE } from '../../mixing/obs/sync/syncScene'
import {
  onOutputsChanged,
  onSceneSelected,
} from '../../schedule-automation/automationEvents'

export { getOBSConfig, updateOBSConfig } from './config'
export { connectObs } from './connectObs'
export { detectContentType } from './content-type-detector'
export {
  getSceneAutomationState,
  getSceneForContentType,
  handleContentTypeChange,
  resetAutomationState,
  setSceneAutomationEnabled,
} from './scene-automation'
export {
  createScene,
  deleteScene,
  getAllSceneShortcuts,
  getScenes,
  getVisibleScenes,
  reorderScenes,
  switchScene,
  updateScene,
} from './scenes'
export {
  startRecording,
  startStreaming,
  stopRecording,
  stopStreaming,
} from './streaming'
export { broadcastOBSCurrentScene, obsConnection }

export function initializeOBSCallbacks() {
  // A camera sync test's own scene is never Church Hub's, even when OBS tells
  // of it late: once the test puts OBS back, the scene it went back to is
  // followed (announceProgramScene).
  obsConnection.holdScenes(
    (sceneName) => sceneName === SYNC_SCENE || isSyncTestRunning(),
  )
  obsConnection.setCurrentSceneCallback((sceneName) => {
    broadcastOBSCurrentScene(sceneName)
    // The Cameras place shows which scene is on program.
    emitMixingEvent({ type: 'obs_sync' })
    onSceneSelected(sceneName)
    followObsScene(sceneName)
  })

  noteInputsOpened()

  // Each retry of a missing OBS reports the same status again: only a
  // change reaches the open pages, so an idle window hears nothing.
  let lastConnection = ''
  obsConnection.setConnectionStatusCallback((status) => {
    const connection = `${status.connected} ${status.host}:${status.port}`
    if (connection === lastConnection) return
    lastConnection = connection
    broadcastOBSConnectionStatus({
      ...status,
      updatedAt: Date.now(),
    })
    // The Cameras place shows whether OBS is there.
    emitMixingEvent({ type: 'obs_sync' })
    // So does the Automations page: which scenes can come on.
    automationsChanged()
    // A test can't go on without OBS; when OBS is back, it goes back as the
    // test found it (also after a restart).
    // The broadcast mix's feeds go back into OBS; without OBS, no scene picks its profile.
    void syncObsFeeds()
    watchSounds(status.connected)
    if (!status.connected) followBroadcastScene(null)
    if (!status.connected) abandonSyncTest('OBS disconnected during the test.')
    if (status.connected) {
      void recoverSyncTest(obsRequester()).catch((error: unknown) =>
        mixingLogger.warn('Could not put OBS back after a sync test', {
          error: String(error),
        }),
      )
    }
  })

  // A scene added, renamed or removed in OBS itself
  obsConnection.setScenesListCallback(() => {
    broadcastOBSScenesChanged()
    automationsChanged()
    // A new scene gets the broadcast mix's feeds too.
    void syncObsFeeds()
  })

  obsConnection.setStreamingStatusCallback((status) => {
    broadcastOBSStreamingStatus({
      ...status,
      updatedAt: Date.now(),
    })
    // OBS's settings show whether its sound may be switched now.
    emitMixingEvent({ type: 'broadcast' })
    // A camera sync test's own recording starts no automation.
    if (!isSyncTestRunning()) {
      onOutputsChanged(status, obsConnection.isConnected())
    }
  })

  // Register status provider for new WebSocket clients
  setOBSStatusProvider(() => ({
    connection: {
      ...obsConnection.getConnectionStatus(),
      updatedAt: Date.now(),
    },
    streaming: {
      ...obsConnection.getStreamingStatus(),
      updatedAt: Date.now(),
    },
    currentScene: obsConnection.getCurrentScene(),
  }))
}

/** At start, where that is switched on: OBS is connected, and again whenever it comes back. */
export async function initializeOBSAutoConnect() {
  try {
    const config = await getOBSConfig()
    if (!config.autoConnect) return

    // biome-ignore lint/suspicious/noConsole: Startup logging
    console.log(
      `[obs] Initializing OBS connection to ${config.host}:${config.port}...`,
    )

    obsConnection.enableAutoReconnect(true)

    // Attempt initial connection
    try {
      await obsConnection.connect(config.host, config.port, config.password)
      // biome-ignore lint/suspicious/noConsole: Startup logging
      console.log('[obs] Successfully connected to OBS')
    } catch (error) {
      // biome-ignore lint/suspicious/noConsole: Startup logging
      console.log(
        `[obs] Initial connection failed, will retry automatically: ${error}`,
      )
      // Auto-reconnect will handle retries - it keeps trying forever
    }
  } catch (error) {
    // biome-ignore lint/suspicious/noConsole: Startup logging
    console.error('[obs] Failed to initialize auto-connect:', error)
  }
}
