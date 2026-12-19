import type { ToolWriter } from './types'
import { fieldChanges, type MixFields, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'

export interface MainInput {
  on?: boolean
  /** dB. */
  level?: number
  /** Balance. */
  pan?: number
  /** Any other parameter of the main by its path (`insert/on`, `dyn/thr`, `eq/1/g`). */
  values?: MixFields
}

/** The main mix: level, balance, and its processing. AI Mixing: /mixing-main. */
export function setMain(
  { pan, values, ...main }: MainInput,
  writer: ToolWriter,
): Promise<TrackedResult> {
  return writeChanges(
    fieldChanges({ kind: 'main' }, { ...main, 'mix/pan': pan, ...values }),
    writer,
  )
}
