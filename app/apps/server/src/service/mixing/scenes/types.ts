import type { MixParamValue, MixValue } from '../types'

/** A snapshot (taken, captured, imported) or a console backup (on connect, on demand, before an import). */
export type SceneKind = 'snapshot' | 'backup'

/**
 * How it was made: by hand (`manual`), Capture in the Changes view (`capture`),
 * on connecting the console (`connect`), from a file (`import`).
 */
export type SceneOrigin = 'manual' | 'capture' | 'connect' | 'import'

/** Which scene layout its lines follow: an X32/M32 (and the practice mixer) or an X Air. */
export type SceneFamily = 'x32' | 'xair'

/** A whole scene of the console, without its lines. */
export interface MixScene {
  id: number
  kind: SceneKind
  origin: SceneOrigin
  /** The saved console it was read from (Setup › Consoles); null when unknown. */
  consoleId: string | null
  family: SceneFamily
  name: string
  nodeCount: number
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
}

/** What a restore wrote, or would write (`dryRun`). */
export interface RestoreResult {
  /** The parameters that differ from now, as they'll be written. */
  planned: MixDiffEntry[]
  /** The change group it was written as (undo it as one); null on a dry run or with nothing to write. */
  groupId: string | null
  applied: number
  skipped: number
  failed: { address: string; error: string } | null
}
