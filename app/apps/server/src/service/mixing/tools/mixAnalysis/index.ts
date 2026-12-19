import { audioAnalyzeTool } from './audioAnalyze'
import { audioCaptureTool } from './audioCapture'
import { audioSimulateTool } from './audioSimulate'
import { audioSpectrogramTool } from './audioSpectrogram'
import { mixCheckTool } from './mixCheck'

/**
 * The mix analysis: the channels' audio taken without touching the console, measured per channel and between them,
 * and a change's after simulated on it.
 */
export const mixAnalysisTools = [
  audioCaptureTool,
  audioAnalyzeTool,
  audioSpectrogramTool,
  audioSimulateTool,
  mixCheckTool,
] as const
