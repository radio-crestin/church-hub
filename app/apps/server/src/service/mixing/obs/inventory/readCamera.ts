import { RENDER_DELAY_KIND } from './inputKinds'
import type { ObsRequester } from '../obsRequester'
import type { ObsCamera } from '../types'

interface FilterEntry {
  filterName: string
  filterKind: string
  filterEnabled: boolean
  filterSettings: { delay_ms?: number }
}

/** A video input's Render Delay filters, and their enabled total. */
export async function readCamera(
  obs: ObsRequester,
  name: string,
  kind = '',
): Promise<ObsCamera> {
  const { filters } = await obs.request<{ filters: FilterEntry[] }>(
    'GetSourceFilterList',
    { sourceName: name },
  )
  const delays = filters
    .filter((f) => f.filterKind === RENDER_DELAY_KIND)
    .map((f) => ({
      name: f.filterName,
      delayMs: Number(f.filterSettings.delay_ms ?? 0),
      enabled: f.filterEnabled,
    }))
  return {
    name,
    kind,
    renderDelayMs: delays
      .filter((f) => f.enabled)
      .reduce((sum, f) => sum + f.delayMs, 0),
    filters: delays,
  }
}
