import { getOBSConfig } from './config'
import { obsConnection } from './websocket-client'
import {
  broadcastOBSConnectionStatus,
  broadcastOBSCurrentScene,
  broadcastOBSScenesChanged,
  broadcastOBSStreamingStatus,
  setOBSStatusProvider,
} from '../../../websocket'
import { followObsScene } from '../../mixing/follow'
import {
  onOutputsChanged,
  onSceneSelected,
} from '../../schedule-automation/automationEvents'

export { getOBSConfig, updateOBSConfig } from './config'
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
  obsConnection.setCurrentSceneCallback((sceneName) => {
    broadcastOBSCurrentScene(sceneName)
    onSceneSelected(sceneName)
    followObsScene(sceneName)
  })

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
  })

  // A scene added, renamed or removed in OBS itself
  obsConnection.setScenesListCallback(broadcastOBSScenesChanged)

  obsConnection.setStreamingStatusCallback((status) => {
    broadcastOBSStreamingStatus({
      ...status,
      updatedAt: Date.now(),
    })
    onOutputsChanged(status, obsConnection.isConnected())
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

export async function initializeOBSAutoConnect() {
  try {
    const config = await getOBSConfig()

    // biome-ignore lint/suspicious/noConsole: Startup logging
    console.log(
      `[obs] Initializing OBS connection to ${config.host}:${config.port}...`,
    )

    // Always enable auto-reconnect to maintain permanent connection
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
