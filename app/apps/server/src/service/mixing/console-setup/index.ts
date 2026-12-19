/**
 * The console setup (Mixing › Settings › Console setup): a whole-console layout
 * planned from the stage and the performers, reviewed as a diff, applied by
 * a person (an agent only asks), and undone.
 */
export { type AppliedSetup, applySetup } from './applySetup'
export { compactSetup } from './compactSetup'
export { lastSetupMonitor } from './lastSetupMonitor'
export { planConsole } from './planner/planConsole'
export { type ProposeInput, proposeSetup } from './proposeSetup'
export { requestSetupApproval } from './requestSetupApproval'
export { setupNotesInEnglish } from './setupNotesInEnglish'
export { listConsoleSetups } from './store/listConsoleSetups'
export { requireConsoleSetup } from './store/requireConsoleSetup'
export { stripRisks } from './stripRisks'
export { summarizeDiff } from './summarizeDiff'
export type * from './types'
export { type SetupUndoer, type UndoneSetup, undoSetup } from './undoSetup'
