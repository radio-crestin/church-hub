import { audioAnalyzeTool } from './audioAnalyze'
import { audioCaptureTool } from './audioCapture'
import { audioSpectrogramTool } from './audioSpectrogram'
import { mixCheckTool } from './mixCheck'

/** The mix analysis: the channels' audio taken without touching the console, measured per channel and between them. */
export const mixAnalysisTools = [
  audioCaptureTool,
  audioAnalyzeTool,
  audioSpectrogramTool,
  mixCheckTool,
] as const
