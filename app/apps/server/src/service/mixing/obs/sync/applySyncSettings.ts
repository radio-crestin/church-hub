import { placeSound } from './placeSound'
import { SYNC_FILTER } from './syncScene'
import { cameraDevice } from '../inventory/cameraDevice'
import { RENDER_DELAY_KIND } from '../inventory/inputKinds'
import { readCamera } from '../inventory/readCamera'
import type { ObsRequester } from '../obsRequester'
import type { AppliedSettings, SyncSettings } from '../types'

/**
 * Sets the sync in OBS: the mixer audio's sync offset (by both its ways into
 * OBS, when both are known), and each camera's Render Delay. Church Hub's delay lives in one filter of its own per
 * camera; other Render Delay filters the user added are left as they are
 * and counted in.
 */
export async function applySyncSettings(
  obs: ObsRequester,
  settings: SyncSettings,
): Promise<AppliedSettings> {
  const warnings: string[] = []
  const audio = await placeSound(obs, settings.audio)
  const other = settings.other && (await placeSound(obs, settings.other))
  const cameras: SyncSettings['cameras'] = []
  for (const { name, renderDelayMs } of settings.cameras) {
    const camera = await readCamera(obs, name)
    const ours = camera.filters.find((f) => f.name === SYNC_FILTER)
    const others = camera.filters
      .filter((f) => f.name !== SYNC_FILTER && f.enabled)
      .reduce((sum, f) => sum + f.delayMs, 0)
    let own = Math.round(renderDelayMs - others)
    if (own < 0) {
      warnings.push(
        `${name} already has ${others} ms of Render Delay from other filters, more than the ${renderDelayMs} ms it needs.`,
      )
      own = 0
    }
    const filter = { sourceName: name, filterName: SYNC_FILTER }
    if (own === 0) {
      if (ours) await obs.request('RemoveSourceFilter', filter)
    } else if (ours) {
      await obs.request('SetSourceFilterSettings', {
        ...filter,
        filterSettings: { delay_ms: own },
      })
      if (!ours.enabled) {
        await obs.request('SetSourceFilterEnabled', {
          ...filter,
          filterEnabled: true,
        })
      }
    } else {
      await obs.request('CreateSourceFilter', {
        ...filter,
        filterKind: RENDER_DELAY_KIND,
        filterSettings: { delay_ms: own },
      })
    }
    const device = await cameraDevice(obs, name)
    cameras.push({
      name,
      renderDelayMs: own + others,
      ...(device && { device }),
    })
  }
  return {
    audio,
    ...(other && { other }),
    cameras,
    warnings,
  }
}
