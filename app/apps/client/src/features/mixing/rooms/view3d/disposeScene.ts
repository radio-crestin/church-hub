import type { Material, Object3D, Scene } from 'three'

/** Frees the GPU buffers of a scene's geometries and materials (three.js never does it on its own). */
export function disposeScene(scene: Scene) {
  const materials = new Set<Material>()
  scene.traverse((object: Object3D & { geometry?: { dispose(): void } }) => {
    object.geometry?.dispose()
    const material = (object as { material?: Material | Material[] }).material
    for (const m of [material ?? []].flat()) materials.add(m)
  })
  for (const material of materials) material.dispose()
}
