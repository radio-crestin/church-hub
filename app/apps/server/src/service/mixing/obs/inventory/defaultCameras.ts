import { unusedText } from './useText'
import type { InventoryCamera, ObsInventory } from '../types'

/**
 * The cameras measured when none are named: those visible in the scene
 * named, else in some scene. The others, and why.
 */
export function defaultCameras(
  inventory: ObsInventory,
  scene: string | null = null,
): {
  cameras: InventoryCamera[]
  leftOut: { name: string; why: string }[]
} {
  const used = (c: InventoryCamera) =>
    scene ? c.usedInScenes.includes(scene) : c.usedInScenes.length > 0
  return {
    cameras: inventory.cameras.filter(used),
    leftOut: [
      ...inventory.cameras
        .filter((c) => !used(c))
        .map((c) => ({
          name: c.name,
          why: scene
            ? `not visible in ${scene}`
            : unusedText(c, inventory.scenes),
        })),
      ...inventory.otherVideo
        .filter((v) => v.note)
        .map((v) => ({ name: v.name, why: v.note ?? '' })),
    ],
  }
}
