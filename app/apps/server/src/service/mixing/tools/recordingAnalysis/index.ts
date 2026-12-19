import { alignTracksTool } from './alignTracksTool'
import { recordingAnalyzeTool } from './recordingAnalyze'
import { recordingGainSuggestionsTool } from './recordingGainSuggestions'
import { recordingPeaksTool } from './recordingPeaks'
import { recordingSpectrogramTool } from './recordingSpectrogram'

/** What is in a recording's audio: waveforms, levels and tone, a spectrogram, gains to set from it, two mics lined up. */
export const recordingAnalysisTools = [
  recordingPeaksTool,
  recordingAnalyzeTool,
  recordingSpectrogramTool,
  recordingGainSuggestionsTool,
  alignTracksTool,
] as const
