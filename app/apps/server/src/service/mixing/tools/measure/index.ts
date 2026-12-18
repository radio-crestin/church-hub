import { measureApplyCorrectionsTool } from './measureApplyCorrections'
import { measureGetResultsTool } from './measureGetResults'
import { measureUndoCorrectionsTool } from './measureUndoCorrections'

/**
 * Room measurement on the console (AI Mixing's measure-tools): an analysed
 * measurement's results read, and its corrections applied and undone
 * through the change log.
 * Measuring and analysing come with the audio process (CH-292).
 */
export const measureTools = [
  measureGetResultsTool,
  measureApplyCorrectionsTool,
  measureUndoCorrectionsTool,
] as const
