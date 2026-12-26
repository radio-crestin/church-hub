import { SYNC_FILTER } from './syncScene'
import { cameraDevice } from '../inventory/cameraDevice'
import { RENDER_DELAY_KIND } from '../inventory/inputKinds'
import { readCamera } from '../inventory/readCamera'
import { userDelayMs } from '../inventory/userDelayMs'
import type { ObsRequester } from '../obsRequester'
import type { AppliedSettings, SyncSettings } from '../types'

/**
 * Sets each camera's Render Delay in OBS. Church Hub's delay lives in one filter of its own per camera; other Render
 * Delay filters the user added are left as they are and counted in.
 */
export async function placeCameras(
  obs: ObsRequester,
  wanted: SyncSettings['cameras'],
): Promise<Pick<AppliedSettings, 'cameras' | 'warnings'>> {
  const warnings: string[] = []
  const cameras: AppliedSettings['cameras'] = []
  for (const { name, renderDelayMs } of wanted) {
    const camera = await readCamera(obs, name)
    const ours = camera.filters.find((f) => f.name === SYNC_FILTER)
    const others = userDelayMs(camera)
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
  return { cameras, warnings }
}
