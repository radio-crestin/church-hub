/**
 * A room's stage: its mics and sources on the console's inputs, who sings
 * and plays on them, and what to check when tuning a channel (Mixing ›
 * Settings › Stage, and the room_* stage tools).
 */

export { changeStage } from './changeStage'
export { channelUsers } from './channelUsers'
export { deleteStage } from './deleteStage'
export { findStageInput } from './findStageInput'
export { inputConflicts } from './inputConflicts'
export type * from './inputTypes'
export { linkStagePerformer } from './linkStagePerformer'
export { listStageInputs } from './listStageInputs'
export type { LiveInput } from './liveInput'
export { micsOf } from './micsOf'
export { notesShrinkWarning } from './notesShrinkWarning'
export { readLiveInputs } from './readLiveInputs'
export { readStage } from './readStage'
export { removeStageMic } from './removeStageMic'
export { removeStageSource } from './removeStageSource'
export { setSingerChange } from './setSingerChange'
export { setStageMic } from './setStageMic'
export { setStageSource } from './setStageSource'
export { type SingWhen, singerOn } from './singerOn'
export { stageOf } from './stageOf'
export { stageReport } from './stageReport'
export type * from './types'
export { MIC_TYPES, POLAR_PATTERNS, SOURCE_KINDS } from './types'
export { unlinkStagePerformer } from './unlinkStagePerformer'
