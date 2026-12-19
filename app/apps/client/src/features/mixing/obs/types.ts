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
  lastTest: SyncRun | null
  lastApplied: SyncApplied | null
  profiles: SyncProfile[]
}
