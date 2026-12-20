import type { MixingTool } from './types'

/**
 * Every mixing tool (mixingTools.ts), loaded on first use. Its 1,500 modules
 * build some 6,500 Zod schemas, each with its own methods: loaded at boot
 * they held about 65 MB of a sidecar no agent had called yet (CH-345).
 */
export async function loadMixingTools(): Promise<readonly MixingTool[]> {
  return (await import('./mixingTools')).MIXING_TOOLS
}
