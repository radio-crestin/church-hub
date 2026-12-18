import { consoleSetupApplyTool } from './consoleSetupApply'
import { consoleSetupGetTool } from './consoleSetupGet'
import { consoleSetupPlanTool } from './consoleSetupPlan'
import { consoleSetupUndoTool } from './consoleSetupUndo'

/** The whole-console setup: plan, read, apply (a person; an agent asks) and undo. */
export const consoleSetupTools = [
  consoleSetupPlanTool,
  consoleSetupGetTool,
  consoleSetupApplyTool,
  consoleSetupUndoTool,
] as const
