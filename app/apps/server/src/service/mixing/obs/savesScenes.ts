import { obsConnection } from '../../livestream/obs/websocket-client'
import { mixingLogger } from '../logger'

/** What OBS changes without writing it to disk: after a crash or a power cut it would come back as it was before. */
const UNSAVED = new Set([
  'SetInputMute',
  'SetInputAudioSyncOffset',
  'SetInputSettings',
  'SetSceneItemEnabled',
  'CreateSourceFilter',
  'SetSourceFilterSettings',
  'SetSourceFilterEnabled',
  'RemoveSourceFilter',
])
/** Changes come several at a time: they are saved together. */
const SETTLES_MS = 1000

let timer: ReturnType<typeof setTimeout> | null = null

/**
 * OBS has no request to save, but does when a source moves in the scene shown (OBSBasic `ReorderSources`): one is put
 * where it already is.
 */
async function saveScenes(): Promise<void> {
  const { studioModeEnabled } = await obsConnection.call<{
    studioModeEnabled: boolean
  }>('GetStudioModeEnabled')
  const { currentProgramSceneName, currentPreviewSceneName } =
    await obsConnection.call<{
      currentProgramSceneName?: string
      currentPreviewSceneName?: string
    }>(studioModeEnabled ? 'GetCurrentPreviewScene' : 'GetCurrentProgramScene')
  const sceneName = currentPreviewSceneName ?? currentProgramSceneName
  const { sceneItems } = await obsConnection.call<{
    sceneItems: { sceneItemId: number; sceneItemIndex: number }[]
  }>('GetSceneItemList', { sceneName })
  const [item] = sceneItems
  if (!item) return
  await obsConnection.call('SetSceneItemIndex', {
    sceneName,
    sceneItemId: item.sceneItemId,
    sceneItemIndex: item.sceneItemIndex,
  })
}

/** Has OBS save what this request changed, if it doesn't by itself, once nothing more changes. */
export function savesScenes(requestType: string): void {
  if (!UNSAVED.has(requestType)) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    if (!obsConnection.isConnected()) return
    saveScenes().catch((error: unknown) =>
      mixingLogger.warn('OBS did not save its scenes', {
        error: String(error),
      }),
    )
  }, SETTLES_MS)
}
