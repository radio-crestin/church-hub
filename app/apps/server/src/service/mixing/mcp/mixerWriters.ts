import type { MixingTool } from './types'

const writers = new Set<string>()
const known = Promise.withResolvers<void>()

/**
 * Which tools can write to a mixer, by name, told once the tools are loaded:
 * apart from loadMixingTools, so that what only asks (a conversation) doesn't
 * bring 1,500 modules with it, into the browser's own server either.
 */
export function rememberMixerWriters(tools: readonly MixingTool[]): void {
  for (const tool of tools) {
    if (!tool.readOnly && !tool.review) writers.add(tool.name)
  }
  known.resolve()
}

/** Whether a tool can write to a mixer; false for all until the tools are loaded, as they are once any has run. */
export const writesMixer = (name: string) => writers.has(name)

/** Once the tools are loaded. */
export const mixerWritersKnown = known.promise
