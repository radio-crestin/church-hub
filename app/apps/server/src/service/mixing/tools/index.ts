/**
 * Mixing as service functions, one per AI Mixing tool and command of the
 * console (README: "AI Mixing tools"): the agents area maps each to an MCP
 * tool one-to-one. Every write goes through applyTracked (log, undo, safety).
 */
export { addConsole } from './addConsole'
export { addPracticeConsole } from './addPracticeConsole'
export { connectMixer } from './connectMixer'
export { createConsoleBackup } from './createConsoleBackup'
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
export { latestSpectrogram } from './latestSpectrogram'
export { type ConsoleList, listConsoles } from './listConsoles'
export { listParameters } from './listParameters'
export { pushSnapshot } from './pushSnapshot'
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
export { takeSnapshot } from './takeSnapshot'
export type { MixWriter } from './types'
export { updateConsole } from './updateConsole'
export { waitForMixerChange } from './waitForMixerChange'
export { watchConsole } from './watchConsole'
export { type MixFields } from './writeFields'
// The change log, snapshots and console backups: the service's own functions.
export { type ChangeQuery, listChanges } from '../changes/log/listChanges'
export { netChanges } from '../changes/log/netChanges'
export { restoreMoment } from '../changes/restoreMoment'
export { undoChange } from '../changes/undo/undoChange'
export { undoGroup } from '../changes/undo/undoGroup'
export { deleteScene } from '../scenes/deleteScene'
export { diffScene } from '../scenes/diffScene'
export { getScene } from '../scenes/getScene'
export { importScene } from '../scenes/importScene'
export { listScenes } from '../scenes/listScenes'
export { restoreScene } from '../scenes/restoreScene'
export {
  exportSceneFile,
  importSceneFile,
  listSceneFiles,
} from '../scenes/sceneFiles'
export { takeScene } from '../scenes/takeSnapshot'
export { undeleteScene } from '../scenes/undeleteScene'
export { renameScene } from '../scenes/upsertScene'
