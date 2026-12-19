import { useLayerLabel } from '../../hooks/useLayerLabel'
import type { LayerRef } from '../../types'

/** A layer as the operator knows it: "Default mix", "Song: Amazing grace", "Scene: Predica". */
export function LayerName({ layer }: { layer: LayerRef }) {
  return <>{useLayerLabel(layer)}</>
}
