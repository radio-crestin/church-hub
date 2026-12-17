/**
 * Mixing as service functions, one per AI Mixing tool and command of the
 * console (README: "AI Mixing tools"): the agents area maps each to an MCP
 * tool one-to-one. Every write goes through applyTracked (log, undo, safety).
 */
export { addConsole } from './addConsole'
export { addPracticeConsole } from './addPracticeConsole'
export { connectMixer } from './connectMixer'
export { describeRecording } from './describeRecording'
export { disconnectMixer } from './disconnectMixer'
export { duplicateConsole } from './duplicateConsole'
export { getActiveConsole } from './getActiveConsole'
export { getLevels } from './getLevels'
export {
  getMeters,
  METER_CATEGORIES,
  type MeterCategory,
} from './getMeters'
export { getMixerState } from './getMixerState'
export { getParameters, type ParameterRef } from './getParameters'
export { getRta } from './getRta'
export {
  getSpectrogramImage,
  type ImageToolResult,
  latestSpectrogram,
} from './getSpectrogramImage'
export { type ConsoleList, listConsoles } from './listConsoles'
export { listParameters } from './listParameters'
export { removeConsole } from './removeConsole'
export { type BusInput, setBuses } from './setBuses'
export { type ChannelInput, setChannels } from './setChannels'
export { type DynamicsInput, setDynamics } from './setDynamics'
export { type EqBand, setEq } from './setEq'
export { type FxInput, setFx } from './setFx'
export { type GateInput, setGate } from './setGate'
export { type InputInput, setInput } from './setInput'
export { type MainInput, setMain } from './setMain'
export { type ParameterWrite, setParameters } from './setParameters'
export { type SendInput, setSends } from './setSends'
export { startRtaRecording } from './startRtaRecording'
export { stopRtaRecording } from './stopRtaRecording'
export type { MixWriter } from './types'
export { updateConsole } from './updateConsole'
export { waitForMixerChange } from './waitForMixerChange'
export { type MixFields } from './writeFields'
