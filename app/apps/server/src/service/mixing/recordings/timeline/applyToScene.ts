import type { SceneSchema } from '@church-hub/mixer-osc'

/** Sets one parameter in a scene; false when the scene has no place for it. */
export function applyToScene(
  scene: Map<string, string[]>,
  address: string,
  token: string,
  schema: SceneSchema,
): boolean {
  const located = schema.locate(address)
  const values = located && scene.get(located.node)
  if (!located || !values) return false
  values[located.index] = token
  return true
}
