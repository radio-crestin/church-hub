import { audioAnalyzeTool } from './audioAnalyze'
import { audioCaptureTool } from './audioCapture'
import { audioListenTool } from './audioListen'
import { audioSimulateTool } from './audioSimulate'
import { audioSpectrogramTool } from './audioSpectrogram'
import { mixCheckTool } from './mixCheck'

/**
 * The mix analysis: a channel, a mix or a speaker's feed listened to on its own, the channels' audio taken as routed, measured per channel and between them,
 * and a change's after simulated on it.
 */
export const mixAnalysisTools = [
  audioListenTool,
  audioCaptureTool,
  audioAnalyzeTool,
  audioSpectrogramTool,
  audioSimulateTool,
  mixCheckTool,
] as const
