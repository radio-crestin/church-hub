import { useEffect } from 'react'

import { useFollowStatus } from './useFollowStatus'
import { DEFAULT_LAYER } from '../constants'
import type { LayerRef } from '../types'

/**
 * Opens the Mixer on the scene on air, else the default mix, once: after
 * that the choice stays where the person put it, whatever goes on air.
 */
export function useInitialLayer(
  layer: LayerRef | undefined,
  onChoose: (layer: LayerRef) => void,
) {
  const { data: follow, isError } = useFollowStatus()
  useEffect(() => {
    if (layer || (!follow && !isError)) return
    const scene = follow?.moment.obsScene
    onChoose(scene ? { scope: 'scene', key: scene } : DEFAULT_LAYER)
  }, [layer, follow, isError, onChoose])
}
