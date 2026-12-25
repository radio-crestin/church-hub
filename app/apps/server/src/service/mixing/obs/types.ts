/** OBS camera sync: what OBS has, a sync test, its result and saved settings. */

/** Where an input is used. */
export interface SceneUse {
  /** Scenes it is visible in (itself, and any group or scene it is nested in). */
  usedInScenes: string[]
  /** Scenes it is in, but hidden. */
  hiddenInScenes: string[]
  /** Active on the program scene (or global audio): the stream carries it now. */
  onProgram: boolean
  /** A global audio source (Settings → Audio): mixed whatever the scene. */
  global?: true
}

export interface ObsCamera {
  name: string
  kind: string
  /** All enabled Render Delay filters on it together, in ms. */
  renderDelayMs: number
  filters: { name: string; delayMs: number; enabled: boolean }[]
}

export interface InventoryCamera extends ObsCamera, SceneUse {
  /** An NDI or network feed: as often an overlay (lyrics, slides) as a camera, so ask before measuring it. */
  maybeOverlay?: true
  /** Why it is not in the default set (hidden in every scene, or in none). */
  note?: string
}

export interface ObsAudioInput extends SceneUse {
  name: string
  kind: string
  device?: string
  syncOffsetMs: number
  muted: boolean
  /** Its name or device says it carries the mixer's USB audio (X-USB, X-AIR, XR18…). */
  looksLikeMixer: boolean
  /**
   * For inputs that look like the mixer. `default`: the one the test takes
   * when no audioInput is named (alone on the top rank: on program, else
   * visible in a scene); `ask`: one of several the stream may use; `unused`:
   * hidden in every scene or in none, never taken by default.
   */
  mixerCandidate?: 'default' | 'ask' | 'unused'
  /** It has a picture too (a camera's own sound): listed here only when its device is the mixer. */
  video?: true
}

export interface OtherVideo extends SceneUse {
  name: string
  kind: string
  /** Why a camera kind is here: a media file, or a feed hidden in every scene. */
  note?: string
}

export interface ObsInventory {
  programScene: string
  /** Top to bottom, as OBS shows them. */
  scenes: string[]
  cameras: InventoryCamera[]
  audioInputs: ObsAudioInput[]
  /** Other inputs (browser, media files, captures): they can be measured too when named. */
  otherVideo: OtherVideo[]
  video: { width: number; height: number; fps: number }
  streaming: boolean
  recording: boolean
  /** What the test can't get right as OBS is set up: the mixer carried twice. */
  warnings: string[]
}

/** The flash + beep signal: one white flash with each beep, from the same clock. */
export interface SyncPattern {
  beepHz: number
  beepMs: number
  flashMs: number
  /** When each flash + beep starts, from the first one. */
  offsetsMs: number[]
  /** Time on screen before the first flash, to aim the cameras and hold still. */
  countdownMs: number
  /** With two sounds to measure: when the second one takes over, from the first flash; the screen says so then. */
  switchAtMs?: number
}

export interface CameraDelay {
  /** Median of flash - beep over the pairs, in ms: positive when the picture comes after the sound. */
  delayMs: number
  /** How much the pairs disagree (median absolute deviation, scaled to a standard deviation), in ms. */
  jitterMs: number
  pairs: number
  /** The pattern's flash + beep count. */
  expected: number
  confidence: 'high' | 'medium' | 'low'
  /** Why the result can't be used, when it can't. */
  problem?: string
}

export interface CameraResult extends CameraDelay {
  name: string
  /** Render Delay it had during the test. */
  renderDelayMs: number
  flashContrast: number
  /** Share of the shot that flashed. */
  flashArea: number
}

export interface SyncPlan {
  audio: { name: string; fromMs: number; toMs: number }
  /** The mixer's sound by its other way into OBS, when the test heard it too. */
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

/** One sound's sync offset in OBS. */
export interface SoundOffset {
  name: string
  offsetMs: number
  /**
   * How late it was when that offset was right, by what changes while nobody touches it (soundDelay); null: not known
   * then. Left out for a sound that isn't the mixer's.
   */
  delayMs?: number | null
  /**
   * When it was measured, epoch ms, on a computer that had stalled: right only until OBS opens its card again
   * (hold/surePlace.ts).
   */
  unsure?: number
}

/** A sound Church Hub keeps in sync (holdSounds). */
export interface HeldSound extends SoundOffset {
  /** When it was put there, epoch ms. */
  at: number
  /** The offset Church Hub set last: another one in OBS was set by hand. */
  setMs: number
  /** Worked out from the mixer's other sound, not measured. */
  estimated?: true
}

/** The mixer audio's sync offset and each camera's Render Delay in OBS. */
export interface SyncSettings {
  audio: SoundOffset
  /**
   * The mixer's sound by its other way into OBS (straight from the mixer, or through Church Hub), so it is in sync
   * too when OBS changes to it.
   */
  other?: SoundOffset
  /** `device`: which camera it was, as OBS names it. */
  cameras: { name: string; renderDelayMs: number; device?: string }[]
}

export interface AppliedSettings extends SyncSettings {
  warnings: string[]
}

/**
 * Why the sound must be measured again: it never was; it was only worked out from the mixer's other sound; its offset
 * or a camera's Render Delay was changed in OBS since; a camera is new or shows another device. `stalled`: the computer
 * did, so OBS may play the sound late; Church Hub puts it right once off air.
 */
export type MeasureAgain =
  | 'never'
  | 'estimated'
  | 'changedInObs'
  | 'newCamera'
  | 'stalled'

/** Whether the mixer's sound OBS plays now is lined up with the cameras. */
export interface SoundSync {
  /** The OBS input. */
  name: string
  measuredAt: string | null
  again: MeasureAgain | null
}

/** What a test changed in OBS, to put back: the program scene and the mutes. */
export interface SceneRestore {
  programScene: string
  /** Inputs muted for the test. */
  muted: string[]
  /** Inputs the test measures that were muted. */
  unmuted: string[]
  /** The test's own recording is on: putting OBS back stops it and deletes its clip. */
  recording?: boolean
}

export type RunStatus =
  | 'waiting'
  | 'recording'
  | 'analyzing'
  | 'measured'
  | 'failed'
  | 'cancelled'

/** A sound as the test found it. */
export interface MeasuredSound {
  name: string
  syncOffsetMs: number
  delayMs?: number | null
  /** The computer stalled before the test ended, at this time (`SoundOffset`'s). */
  unsure?: number
}

export interface SyncRun {
  id: string
  status: RunStatus
  createdAt: string
  updatedAt: string
  /** The scene whose cameras were measured, when one was named. */
  scene: string | null
  cameras: { name: string; renderDelayMs: number; userDelayMs?: number }[]
  /** Cameras left out of the default set, and why: hidden in every scene, in none, a media file. */
  leftOutCameras?: { name: string; why: string }[]
  audio: MeasuredSound
  /** The mixer's sound by its other way into OBS, heard in the second round; `problem`: why it wasn't measured. */
  other?: MeasuredSound & { problem?: string }
  micDistanceM: number
  pattern: SyncPattern
  /** The flash page's key: anyone with it can start or cancel this test, so only mixing.control callers see it. */
  token: string
  /** The flash page's path on Church Hub's server (with the token), and its addresses for phones on the network. */
  page: { path: string; network: string[] }
  restore?: SceneRestore
  restoreProblems?: string[]
  clip?: string
  beeps?: { found: number; expected: number; snrDb: number }
  frameMs?: number
  results?: CameraResult[]
  plan?: SyncPlan
  applied?: { at: string; settings: AppliedSettings; profile?: string }
  error?: string
}

/** Saved sync settings, one per setup (a scene, a venue, a camera rig), to put back without measuring again. */
export interface SyncProfile extends SyncSettings {
  name: string
  /** The OBS scene it is for, when it is for one. */
  scene: string | null
  savedAt: string
  /** The measurement it came from, when it came from one. */
  runId: string | null
}

/** The last change Church Hub made to OBS's sync settings, and what they were before, for undo. */
export interface SyncApplied {
  at: string
  /** What did it: the test's result, a profile, an undo. */
  what: string
  before: SyncSettings
  after: AppliedSettings
  /** The sounds kept in sync until then: an undo goes on with them. */
  soundsBefore?: HeldSound[]
}
