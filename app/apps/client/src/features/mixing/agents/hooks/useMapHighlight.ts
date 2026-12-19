import { useMixingTool } from './useMixingTool'
import type { MapHighlight } from '../types'

/** The controls an agent highlights now (Map mode), kept fresh by the `map` ping. */
export function useMapHighlight(enabled = true) {
  const status = useMixingTool<{ highlight: MapHighlight | null }>(
    'map',
    'map_status',
    {},
    enabled,
  )
  return status.data?.highlight ?? null
}
