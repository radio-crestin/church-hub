import { alignTracksTool } from './alignTracksTool'
import { recordingAnalyzeTool } from './recordingAnalyze'
import { recordingGainSuggestionsTool } from './recordingGainSuggestions'
import { recordingPeaksTool } from './recordingPeaks'
import { recordingSpectrogramTool } from './recordingSpectrogram'
import { recordingWaveformTool } from './recordingWaveform'

/** What is in a recording's audio: waveforms, levels and tone, a spectrogram, gains to set from it, two mics lined up. */
export const recordingAnalysisTools = [
  recordingPeaksTool,
  recordingWaveformTool,
  recordingAnalyzeTool,
  recordingSpectrogramTool,
  recordingGainSuggestionsTool,
  alignTracksTool,
] as const
