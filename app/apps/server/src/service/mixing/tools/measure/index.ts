import { measureAnalyzeTool } from './measureAnalyze'
import { measureApplyCorrectionsTool } from './measureApplyCorrections'
import { measureGetResultsTool } from './measureGetResults'
import { measureUndoCorrectionsTool } from './measureUndoCorrections'

/**
 * Room measurement on the console (AI Mixing's measure-tools): a
 * measurement analysed (by the audio process's room-acoustics maths), its
 * results read, and its corrections applied and undone through the change
 * log. Measuring comes with the audio process (CH-292).
 */
export const measureTools = [
  measureAnalyzeTool,
  measureGetResultsTool,
  measureApplyCorrectionsTool,
  measureUndoCorrectionsTool,
] as const
