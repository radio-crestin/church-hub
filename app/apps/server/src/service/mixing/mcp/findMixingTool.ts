import { loadMixingTools } from './loadMixingTools'
import type { MixingTool } from './types'

/** A tool by its name, or undefined. */
export async function findMixingTool(
  name: string,
): Promise<MixingTool | undefined> {
  return (await loadMixingTools()).find((tool) => tool.name === name)
}
