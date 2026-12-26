import { MIXING_TOOL_GROUPS } from './mixingToolGroups'
import type { MixingTool } from './types'
import { takeTurns } from '../../../utils/takeTurns'

let loaded: Promise<readonly MixingTool[]> | null = null
let ready: readonly MixingTool[] = []

/**
 * Every mixing tool, loaded on first use. Their 1,500 modules build some
 * 6,500 Zod schemas, each with its own methods: loaded at boot they held
 * about 65 MB of a sidecar no agent had called yet (CH-345). Loaded a group
 * at a time: all at once they held the slides for half a second (T-400).
 */
export function loadMixingTools(): Promise<readonly MixingTool[]> {
  loaded ??= loadInTurns()
  return loaded
}

/** The tools as far as they are loaded: all of them once any has run, none before. */
export const loadedMixingTools = () => ready

async function loadInTurns(): Promise<MixingTool[]> {
  const turns = takeTurns()
  const tools: MixingTool[] = []
  for (const load of MIXING_TOOL_GROUPS) {
    tools.push(...(await load()))
    await turns.give()
  }
  ready = tools
  return tools
}
