import type { MixingTool } from './types'
import { analysisTools } from '../tools/analysis'
import { captureTools } from '../tools/capture'
import { consoleTools } from '../tools/console'
import { mapTools } from '../tools/map'
import { measureTools } from '../tools/measure'
import { memoryTools } from '../tools/memory'
import { notesTools } from '../tools/notes'
import { pagesTools } from '../tools/pages'
import { playbooksTools } from '../tools/playbooks'
import { roomsTools } from '../tools/rooms'
import { signalTools } from '../tools/signal'

/** Every mixing tool, for MCP and its REST twin (POST /api/mixing/tools/{name}). */
export const MIXING_TOOLS: readonly MixingTool[] = [
  ...consoleTools,
  ...mapTools,
  ...playbooksTools,
  ...memoryTools,
  ...notesTools,
  ...pagesTools,
  ...analysisTools,
  ...roomsTools,
  ...captureTools,
  ...measureTools,
  ...signalTools,
]

/** A tool by its name, or undefined. */
export function findMixingTool(name: string): MixingTool | undefined {
  return MIXING_TOOLS.find((tool) => tool.name === name)
}
