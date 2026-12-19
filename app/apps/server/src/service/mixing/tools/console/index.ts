import { deviceAddTool } from './deviceAdd'
import { deviceAddSoftwareMixerTool } from './deviceAddSoftwareMixer'
import { deviceDuplicateTool } from './deviceDuplicate'
import { deviceListTool } from './deviceList'
import { deviceRemoveTool } from './deviceRemove'
import { deviceUpdateTool } from './deviceUpdate'
import { getActiveDeviceTool } from './getActiveDevice'
import { mixingBussesTool } from './mixingBusses'
import { mixingChannelsTool } from './mixingChannels'
import { mixingCompressorTool } from './mixingCompressor'
import { mixingEqTool } from './mixingEq'
import { mixingFxTool } from './mixingFx'
import { mixingGateTool } from './mixingGate'
import { mixingInputTool } from './mixingInput'
import { mixingMainTool } from './mixingMain'
import { mixingSendsTool } from './mixingSends'
import { mixingStripPresetTool } from './mixingStripPreset'
import { oscConnectDeviceTool } from './oscConnectDevice'
import { oscDisconnectDeviceTool } from './oscDisconnectDevice'
import { oscGenerateSpectrogramTool } from './oscGenerateSpectrogram'
import { oscGenerateSpectrogramPngTool } from './oscGenerateSpectrogramPng'
import { oscGetLevelsTool } from './oscGetLevels'
import { oscGetMetersTool } from './oscGetMeters'
import { oscGetParameterTool } from './oscGetParameter'
import { oscGetRtaTool } from './oscGetRta'
import { oscGetSceneTool } from './oscGetScene'
import { oscGetStateTool } from './oscGetState'
import { oscListChangesTool } from './oscListChanges'
import { oscListDevicesTool } from './oscListDevices'
import { oscListParametersTool } from './oscListParameters'
import { oscRemoveDeviceTool } from './oscRemoveDevice'
import { oscSetLiveTool } from './oscSetLive'
import { oscSetParameterTool } from './oscSetParameter'
import { oscStartRtaRecordingTool } from './oscStartRtaRecording'
import { oscStopRtaRecordingTool } from './oscStopRtaRecording'
import { oscUndoChangeTool } from './oscUndoChange'
import { oscWatchSceneTool } from './oscWatchScene'

/** The console, its meters and its change log as agent tools: one per AI Mixing tool, each calling the service function (README: "Service functions for agents"). */
export const consoleTools = [
  oscListDevicesTool,
  deviceListTool,
  getActiveDeviceTool,
  oscConnectDeviceTool,
  oscDisconnectDeviceTool,
  oscRemoveDeviceTool,
  deviceRemoveTool,
  deviceAddTool,
  deviceAddSoftwareMixerTool,
  deviceUpdateTool,
  deviceDuplicateTool,
  oscGetStateTool,
  oscGetSceneTool,
  oscGetParameterTool,
  oscSetParameterTool,
  oscSetLiveTool,
  oscListParametersTool,
  oscWatchSceneTool,
  oscGetMetersTool,
  oscGetLevelsTool,
  oscGetRtaTool,
  oscStartRtaRecordingTool,
  oscStopRtaRecordingTool,
  oscGenerateSpectrogramTool,
  oscGenerateSpectrogramPngTool,
  mixingEqTool,
  mixingCompressorTool,
  mixingGateTool,
  mixingFxTool,
  mixingSendsTool,
  mixingStripPresetTool,
  mixingBussesTool,
  mixingChannelsTool,
  mixingInputTool,
  mixingMainTool,
  oscListChangesTool,
  oscUndoChangeTool,
] as const
