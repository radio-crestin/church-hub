import { measureApplyCorrectionsTool } from './measureApplyCorrections'
import { measureUndoCorrectionsTool } from './measureUndoCorrections'

/**
 * Room measurement on the console (AI Mixing's measure-tools): an analysed
 * measurement's corrections applied and undone through the change log.
 * Measuring and analysing come with the audio process (CH-292).
 */
export const measureTools = [
  measureApplyCorrectionsTool,
  measureUndoCorrectionsTool,
] as const
