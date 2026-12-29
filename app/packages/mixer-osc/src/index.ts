// The console core Church Hub uses: what the server imports from @church-hub/mixer-osc.
export { type KnobChange, KnobChanges } from './changes/knob-changes.js'
export { OwnWrites } from './changes/own-writes.js'
export type { ConsoleDriver } from './device/console-driver.js'
export type {
  ConnectionConfig,
  DeviceDriver,
  ParameterMetadata,
  ParameterType,
  ParameterValue,
  SetOptions,
} from './device/device-driver.js'
export type { MeterBankData, MeterSnapshot } from './device/meter-state.js'
export { getRtaFrequencies, type RtaSnapshot } from './device/rta-state.js'
export { fileSceneStores } from './drivers/mock/file-scene-stores.js'
export { memorySceneStores } from './drivers/mock/memory-scene-stores.js'
export { MockDriver } from './drivers/mock/mock-driver.js'
export { blankScene } from './drivers/mock/mock-scene.js'
export type { SceneStore, SceneStores } from './drivers/mock/scene-store.js'
export {
  SOLO_SWITCH_COUNT,
  type SoloModel,
  type SoloStrip,
  type SoloStripKind,
  type SoloSwitch,
  soloSwitchAddress,
  soloSwitches,
  soloSwitchFor,
  soloSwitchForAddress,
  soloSwitchStrip,
} from './drivers/solo-switches.js'
export {
  pad3,
  WING_COLORS,
  WING_COUNTS,
  WING_NATIVE_PORT,
  WING_OUTPUTS,
  WING_PORT,
  wingPreampOf,
} from './drivers/wing/wing-constants.js'
export { WingDriver } from './drivers/wing/wing-driver.js'
export {
  fromWingModelToken,
  isWingModelAddress,
  type WingModelParam,
  wingModelParamAt,
  wingModelParams,
} from './drivers/wing/wing-models.js'
export { wingNamedModelOf } from './drivers/wing/wing-parameters.js'
export {
  CARD_ROUTING_BLOCKS,
  pad2,
  X32_OUTPUT_TAPS,
  X32_PORT,
} from './drivers/x32/x32-constants.js'
export { X32Driver } from './drivers/x32/x32-driver.js'
export {
  XAIR_CH_RTNSRC_VALUES,
  XAIR_EQ_MODES,
  XAIR_GEQ_BANDS,
  XAIR_INSERT_SLOT,
  XAIR_INSRC_VALUES,
  XAIR_PORT,
  XAIR_RTN_RTNSRC_VALUES,
  type XairPatch,
  xairChannelsOnSocket,
  xairEnumIndex,
  xairTapIsSocket,
  xairUsbSourceLabel,
} from './drivers/xair/xair-constants.js'
export { XairDriver } from './drivers/xair/xair-driver.js'
export {
  type FxParamDef,
  fxFromToken,
  fxFromWire,
  fxParam,
  fxParams,
  fxToken,
  fxToWire,
} from './drivers/xair/xair-fx.js'
export { type MixerOscLogger, setMixerOscLogger } from './logger.js'
export {
  decodeOscMessage,
  encodeOscMessage,
  OscClient,
} from './osc/osc-client.js'
export type { OscArg, OscMessage } from './osc/osc-types.js'
export {
  type DiffCategory,
  type DiffEntry,
  type DiffGroup,
  describeSceneDiff,
  diffScenes,
  type FieldChange,
  groupDiff,
  mergeScene,
  type SceneSelection,
  sameValue,
  selectScene,
  stripNames,
  toDiffEntry,
} from './scene/scene-diff.js'
export {
  describeAddress,
  formatValue,
  getSceneSchema,
  nodeSection,
  type SceneSchema,
} from './scene/scene-schema.js'
export {
  ABSENT_TOKEN,
  formatScnLine,
  humanToScnToken,
  parseScene,
  sceneToLines,
  scnTokenToHuman,
  unquote,
} from './scene/scn-format.js'
