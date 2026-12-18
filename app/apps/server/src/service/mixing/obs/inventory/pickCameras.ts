import { defaultCameras } from './defaultCameras'
import { readCamera } from './readCamera'
import { MixingInputError } from '../../console/mixingErrors'
import type { ObsRequester } from '../obsRequester'
import type { ObsCamera, ObsInventory } from '../types'

/**
 * The cameras named, else the ones visible in the scene named (or in some
 * scene); with the cameras that default left out, and why.
 */
export async function pickCameras(
  obs: ObsRequester,
  inventory: ObsInventory,
  names: string[] | undefined,
  scene: string | null = null,
): Promise<{ cameras: ObsCamera[]; leftOut: { name: string; why: string }[] }> {
  if (scene && !inventory.scenes.includes(scene)) {
    throw new MixingInputError(
      `OBS has no scene "${scene}". Scenes: ${inventory.scenes.join(', ')}.`,
    )
  }
  if (!names?.length) {
    const { cameras, leftOut } = defaultCameras(inventory, scene)
    if (cameras.length === 0) {
      const others = inventory.otherVideo
        .filter((v) => !v.note)
        .map((v) => v.name)
      const where = scene ? `in ${scene}` : 'in a scene'
      throw new MixingInputError(
        leftOut.length
          ? `No camera is visible ${where}: ${leftOut.map((c) => `${c.name} (${c.why})`).join(', ')}. Ask the user which to measure and name them (cameras).`
          : `OBS has no camera inputs. Name the video inputs to measure${others.length ? ` (OBS has ${others.join(', ')})` : ''}.`,
      )
    }
    return { cameras, leftOut }
  }
  const known = new Set([
    ...inventory.cameras.map((c) => c.name),
    ...inventory.otherVideo.map((v) => v.name),
  ])
  const missing = names.filter((n) => !known.has(n))
  if (missing.length) {
    throw new MixingInputError(
      `OBS has no input named ${missing.map((n) => `"${n}"`).join(', ')}.`,
    )
  }
  const cameras = await Promise.all(
    names.map(
      (name) =>
        inventory.cameras.find((c) => c.name === name) ?? readCamera(obs, name),
    ),
  )
  return { cameras, leftOut: [] }
}
