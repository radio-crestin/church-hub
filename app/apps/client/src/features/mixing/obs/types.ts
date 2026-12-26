/** What the OBS camera sync tools answer (server service/mixing/obs). */

export interface ObsSceneUse {
  usedInScenes: string[]
  hiddenInScenes: string[]
  onProgram: boolean
  global?: true
}

export interface ObsCamera extends ObsSceneUse {
  name: string
  kind: string
  renderDelayMs: number
  /** An NDI or network feed: may be an overlay rather than a camera. */
  maybeOverlay?: true
  note?: string
}

export interface ObsAudioInput extends ObsSceneUse {
  name: string
  kind: string
  device?: string
  syncOffsetMs: number
  muted: boolean
  looksLikeMixer: boolean
  mixerCandidate?: 'default' | 'ask' | 'unused'
}

export interface SyncPattern {
  beepHz: number
  beepMs: number
  flashMs: number
  offsetsMs: number[]
  countdownMs: number
  /** With two sounds to measure: when the second one takes over, from the first flash. */
  switchAtMs?: number
}

export interface CameraResult {
  name: string
  delayMs: number
  jitterMs: number
  pairs: number
  expected: number
  confidence: 'high' | 'medium' | 'low'
  problem?: string
  renderDelayMs: number
}

export interface SyncPlan {
  audio: { name: string; fromMs: number; toMs: number }
  /** The mixer's sound by its other way into OBS. */
  other?: { name: string; fromMs: number; toMs: number }
  cameras: {
    name: string
    beforeMs: number
    renderDelayFromMs: number
    renderDelayToMs: number
    afterMs: number
  }[]
  warnings: string[]
}

export type SyncStatus =
  | 'waiting'
  | 'recording'
  | 'analyzing'
  | 'measured'
  | 'failed'
  | 'cancelled'

export interface SyncRun {
  id: string
  status: SyncStatus
  createdAt: string
  updatedAt: string
  scene: string | null
  cameras: { name: string; renderDelayMs: number }[]
  leftOutCameras?: { name: string; why: string }[]
  audio: { name: string; syncOffsetMs: number }
  /** The mixer's sound by its other way into OBS; `problem` says why it wasn't measured. */
  other?: { name: string; syncOffsetMs: number; problem?: string }
  pattern: SyncPattern
  /** The flash page's key and links: only for those who may run the test. */
  token?: string
  page?: { path: string; network: string[] }
  beeps?: { found: number; expected: number; snrDb: number }
  frameMs?: number
  results?: CameraResult[]
  plan?: SyncPlan
  applied?: { at: string; profile?: string }
  restoreProblems?: string[]
  error?: string
}

export interface SyncSettings {
  audio: { name: string; offsetMs: number }
  other?: { name: string; offsetMs: number }
  cameras: { name: string; renderDelayMs: number }[]
}

export interface SyncProfile extends SyncSettings {
  name: string
  scene: string | null
  savedAt: string
  runId: string | null
}

export interface SyncApplied {
  at: string
  what: string
  before: SyncSettings
  after: SyncSettings & { warnings: string[] }
}

/** Whether OBS's sound is lined up with the cameras, and why it must be measured again. */
export interface SoundSync {
  name: string
  measuredAt: string | null
  again: 'never' | 'estimated' | 'changedInObs' | 'newCamera' | 'stalled' | null
}

export interface ObsStatus {
  connection: {
    connected: boolean
    host: string
    port: number
    passwordSaved: boolean
  }
  error?: string
  programScene?: string
  scenes?: string[]
  cameras?: ObsCamera[]
  audioInputs?: ObsAudioInput[]
  streaming?: boolean
  recording?: boolean
  warnings?: string[]
  /** The mixer's sound OBS plays; null: none, or more than one. */
  soundSync?: SoundSync | null
  lastTest: SyncRun | null
  lastApplied: SyncApplied | null
  profiles: SyncProfile[]
}
