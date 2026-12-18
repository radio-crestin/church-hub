import { gridFor } from './gridFor'
import { restoreScene } from './restoreScene'
import { SYNC_SCENE } from './syncScene'
import { mixingLogger } from '../../logger'
import type { ObsRequester } from '../obsRequester'
import type { SceneRestore } from '../types'

/** Item alignment: top left (OBS_ALIGN_TOP | OBS_ALIGN_LEFT); bounds alignment: centre. */
const TOP_LEFT = 5
const CENTRE = 0

async function buildScene(
  obs: ObsRequester,
  cameras: string[],
  mixerAudio: string,
  canvas: { width: number; height: number },
  restore: SceneRestore,
): Promise<void> {
  await obs.request('CreateScene', { sceneName: SYNC_SCENE })
  const grid = gridFor(cameras.length)
  const tileW = canvas.width / grid.cols
  const tileH = canvas.height / grid.rows
  for (const [i, sourceName] of cameras.entries()) {
    const { sceneItemId } = await obs.request<{ sceneItemId: number }>(
      'CreateSceneItem',
      { sceneName: SYNC_SCENE, sourceName, sceneItemEnabled: true },
    )
    await obs.request('SetSceneItemTransform', {
      sceneName: SYNC_SCENE,
      sceneItemId,
      sceneItemTransform: {
        positionX: (i % grid.cols) * tileW,
        positionY: Math.floor(i / grid.cols) * tileH,
        alignment: TOP_LEFT,
        boundsType: 'OBS_BOUNDS_SCALE_INNER',
        boundsAlignment: CENTRE,
        boundsWidth: tileW,
        boundsHeight: tileH,
        rotation: 0,
        cropLeft: 0,
        cropRight: 0,
        cropTop: 0,
        cropBottom: 0,
      },
    })
  }
  // An audio input that lives in a scene is only heard when its scene is on program: add it to ours.
  if (!cameras.includes(mixerAudio)) {
    await obs
      .request('CreateSceneItem', {
        sceneName: SYNC_SCENE,
        sourceName: mixerAudio,
      })
      .catch((error: unknown) =>
        // A global audio source (Settings › Audio) is heard without a scene.
        mixingLogger.debug('The mixer audio stays out of the test scene', {
          input: mixerAudio,
          error: String(error),
        }),
      )
  }

  const { inputs } = await obs.request<{ inputs: { inputName: string }[] }>(
    'GetInputList',
  )
  for (const { inputName } of inputs) {
    const mute = await obs
      .request<{ inputMuted: boolean }>('GetInputMute', { inputName })
      // 604: an input without audio, nothing to mute.
      .catch(() => null)
    if (!mute) continue
    const isMixer = inputName === mixerAudio
    if (isMixer && mute.inputMuted) {
      await obs.request('SetInputMute', { inputName, inputMuted: false })
      restore.unmuted.push(inputName)
    } else if (!isMixer && !mute.inputMuted) {
      await obs.request('SetInputMute', { inputName, inputMuted: true })
      restore.muted.push(inputName)
    }
  }
  await obs.request('SetCurrentProgramScene', { sceneName: SYNC_SCENE })
}

/**
 * Puts every camera side by side in a scene of its own, on program, with
 * only the mixer audio unmuted, so one OBS recording holds what the stream
 * would get. Returns what to put back; on a failure it puts it back itself.
 */
export async function prepareTestScene(
  obs: ObsRequester,
  cameras: string[],
  mixerAudio: string,
  canvas: { width: number; height: number },
): Promise<SceneRestore> {
  const { currentProgramSceneName } = await obs.request<{
    currentProgramSceneName: string
  }>('GetCurrentProgramScene')
  const restore: SceneRestore = {
    programScene: currentProgramSceneName,
    muted: [],
    unmuted: [],
  }
  if (currentProgramSceneName === SYNC_SCENE) {
    const { scenes } = await obs.request<{ scenes: { sceneName: string }[] }>(
      'GetSceneList',
    )
    const other = scenes.find((s) => s.sceneName !== SYNC_SCENE)?.sceneName
    if (!other) throw new Error('OBS has no scene of its own to go back to.')
    restore.programScene = other
    await obs.request('SetCurrentProgramScene', { sceneName: other })
  }
  // A scene left from a test that was cut short.
  await obs
    .request('RemoveScene', { sceneName: SYNC_SCENE })
    .catch((error: unknown) =>
      mixingLogger.debug('No test scene left over to remove', {
        error: String(error),
      }),
    )
  try {
    await buildScene(obs, cameras, mixerAudio, canvas, restore)
  } catch (error) {
    await restoreScene(obs, restore)
    throw error
  }
  return restore
}
