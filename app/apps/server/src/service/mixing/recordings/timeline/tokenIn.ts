import type { SceneSchema } from '@church-hub/mixer-osc'

/** The .scn token a scene holds for a parameter, or null. */
export function tokenIn(
  scene: Map<string, string[]>,
  address: string,
  schema: SceneSchema,
): string | null {
  const located = schema.locate(address)
  return (located && scene.get(located.node)?.[located.index]) ?? null
}
