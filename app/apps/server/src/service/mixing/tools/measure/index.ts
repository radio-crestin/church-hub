import { measureAnalyzeTool } from './measureAnalyze'
import { measureApplyCorrectionsTool } from './measureApplyCorrections'
import { measureGetResultsTool } from './measureGetResults'
import { measureSpeakersTool } from './measureSpeakers'
import { measureUndoCorrectionsTool } from './measureUndoCorrections'

/**
 * Room measurement on the console (AI Mixing's measure-tools): speakers
 * swept through the audio process with the console routed for each, the
 * measurement analysed (room-acoustics' maths), its results read, and its
 * corrections applied and undone through the change log.
 */
export const measureTools = [
  measureSpeakersTool,
  measureAnalyzeTool,
  measureGetResultsTool,
  measureApplyCorrectionsTool,
  measureUndoCorrectionsTool,
] as const
