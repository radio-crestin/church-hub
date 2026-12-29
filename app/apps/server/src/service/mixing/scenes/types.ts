import type { NamedSetting } from '../console/namedSetting'
import { MIXER_FAMILIES, type MixerFamily } from '../family/mixerFamily'
import type { MixParamValue, MixValue } from '../types'

/**
 * A snapshot (taken, captured, imported), a console backup (on connect, on
 * demand, before an import), or a console's saved configuration or its
 * default one (the configurations' selector, service/mixing/mixers): listed
 * apart from the other two.
 */
export type SceneKind = 'snapshot' | 'backup' | 'configuration' | 'default'

/**
 * How it was made: by hand (`manual`), Capture in Changes (`capture`),
 * on connecting the console (`connect`), from a file (`import`).
 */
export type SceneOrigin = 'manual' | 'capture' | 'connect' | 'import'

/** Which scene layout its lines follow: an X32/M32 (and the practice mixer) or an X Air. */
export type SceneFamily = MixerFamily

/** The longest name a snapshot, backup or locator takes. */
export const MAX_SCENE_NAME = 120

/** The largest scene file an import takes: a whole X32 scene is about 200 KB. */
export const MAX_SCENE_FILE_BYTES = 1024 * 1024

/** The scene families Church Hub reads and writes. */
export const SCENE_FAMILIES: SceneFamily[] = MIXER_FAMILIES

/**
 * Setup in a scene that isn't the sound: routing, phantom power, the
 * console's own settings (oscillator, talkback, solo bus). A restore writes
 * it only when asked for it by name.
 */
export type SceneSetup = 'routing' | 'phantom' | 'console'

/** A whole scene of the console, without its lines. */
export interface MixScene {
  id: number
  kind: SceneKind
  origin: SceneOrigin
  /** The saved console it was read from (Settings › Mixing › Devices); null when unknown. */
  consoleId: string | null
  family: SceneFamily
  name: string
  nodeCount: number
  /** How many nodes the console never answered for when it was read (0: whole); a restore leaves those as they are. */
  missing: number
  /** Unix ms. */
  createdAt: number
  updatedAt: number
}

/** A scene with its .scn lines. */
export interface MixSceneWithLines extends MixScene {
  lines: string[]
}

/**
 * One parameter that differs: by the same names as the change log
 * (`target`, `param`), from `before` to `after`. `count`: how many logged
 * changes it took (a diff of the log); 1 for scenes.
 */
export interface MixDiffEntry extends Pick<MixValue, 'target' | 'param'> {
  /** The console's OSC address (scene diffs). */
  address?: string
  before: MixParamValue | null
  after: MixParamValue | null
  count: number
  /** A numbered setting (`dyn/par/02`) as the model a WING's block holds names it (the later one's, in a scene diff). */
  setting?: NamedSetting
  /** Scene diffs: setup a restore leaves alone unless asked (routing, +48V, console settings). */
  setup?: SceneSetup
}

/** What a restore wrote, or would write (`dryRun`). */
export interface RestoreResult {
  /** The parameters that differ from now, as they'll be written. */
  planned: MixDiffEntry[]
  /** The change group it was written as (undo it as one); null on a dry run or with nothing to write. */
  groupId: string | null
  applied: number
  skipped: number
  /** The write that failed (the console stopped answering): what came before it is on the console and in `groupId`, so Undo still takes it back. */
  failed: { address: string; error: string } | null
  /** True when `failed`, or when some nodes were never read (`unread`): only part of it was written. */
  partial: boolean
  /** Scene nodes the console didn't answer for, even asked again: left as they are. */
  unread: string[]
  /** Setup that differs and was left as it is, by kind; restore again with `withSetup` to write it too. */
  held: { setup: SceneSetup; count: number }[]
}
