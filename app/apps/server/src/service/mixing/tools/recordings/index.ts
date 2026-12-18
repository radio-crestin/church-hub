import { oscListAudioDevicesTool } from './oscListAudioDevices'
import { oscSetAudioDeviceTool } from './oscSetAudioDevice'
import { oscStartRecordingTool } from './oscStartRecording'
import { oscStopRecordingTool } from './oscStopRecording'
import { playbackFileTool } from './playbackFile'
import { playbackStartTool } from './playbackStart'
import { playbackStatusTool } from './playbackStatus'
import { playbackStopTool } from './playbackStop'
import { playbackUpdateTool } from './playbackUpdate'
import { recordingDeleteTool } from './recordingDelete'
import { recordingExportStemsTool } from './recordingExportStems'
import { recordingFilesTool } from './recordingFiles'
import { recordingListTool } from './recordingList'
import { recordingNoteAddTool } from './recordingNoteAdd'
import { recordingNoteDeleteTool } from './recordingNoteDelete'
import { recordingNoteUpdateTool } from './recordingNoteUpdate'
import { recordingPauseTool } from './recordingPause'
import { recordingResumeTool } from './recordingResume'
import { recordingRevealTool } from './recordingReveal'
import { recordingStartTool } from './recordingStart'
import { recordingStopTool } from './recordingStop'
import { recordingUpdateTool } from './recordingUpdate'

/** Multitrack recordings, playback through the console and the sound cards (Mixing › Recordings). */
export const recordingsTools = [
  oscListAudioDevicesTool,
  oscSetAudioDeviceTool,
  oscStartRecordingTool,
  oscStopRecordingTool,
  recordingListTool,
  recordingStartTool,
  recordingStopTool,
  recordingPauseTool,
  recordingResumeTool,
  recordingUpdateTool,
  recordingDeleteTool,
  recordingNoteAddTool,
  recordingNoteUpdateTool,
  recordingNoteDeleteTool,
  recordingExportStemsTool,
  recordingRevealTool,
  recordingFilesTool,
  playbackStartTool,
  playbackFileTool,
  playbackStatusTool,
  playbackUpdateTool,
  playbackStopTool,
] as const
