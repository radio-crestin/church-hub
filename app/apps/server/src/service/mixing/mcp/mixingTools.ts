import type { MixingTool } from './types'
import { analysisTools } from '../tools/analysis'
import { appDataTools } from '../tools/appData'
import { changesTools } from '../tools/changes'
import { consoleTools } from '../tools/console'
import { hostFxTools } from '../tools/hostFx'
import { listenTools } from '../tools/listen'
import { mapTools } from '../tools/map'
import { memoryTools } from '../tools/memory'
import { monitorTools } from '../tools/monitor'
import { notesTools } from '../tools/notes'
import { obsTools } from '../tools/obs'
import { pagesTools } from '../tools/pages'
import { playbooksTools } from '../tools/playbooks'
import { recordingsTools } from '../tools/recordings'
import { routingTools } from '../tools/routing'
import { scenesTools } from '../tools/scenes'
import { signalTools } from '../tools/signal'

/** Every mixing tool, for MCP and its REST twin (POST /api/mixing/tools/{name}). */
export const MIXING_TOOLS: readonly MixingTool[] = [
  ...consoleTools,
  ...routingTools,
  ...hostFxTools,
  ...listenTools,
  ...monitorTools,
  ...changesTools,
  ...scenesTools,
  ...appDataTools,
  ...mapTools,
  ...playbooksTools,
  ...memoryTools,
  ...notesTools,
  ...pagesTools,
  ...analysisTools,
  ...obsTools,
  ...recordingsTools,
  ...signalTools,
]

/** A tool by its name, or undefined. */
export function findMixingTool(name: string): MixingTool | undefined {
  return MIXING_TOOLS.find((tool) => tool.name === name)
}
