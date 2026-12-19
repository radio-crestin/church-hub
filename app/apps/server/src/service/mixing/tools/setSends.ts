import type { ToolWriter } from './types'
import { fieldChanges, writeChanges } from './writeFields'
import type { TrackedResult } from '../changes/types'

export interface SendInput {
  channel: number
  /** The bus it feeds (X Air: 7-10 are its FX sends). */
  bus: number
  on?: boolean
  /** dB. */
  level?: number
  pan?: number
  /** Where it taps the channel: X32 `type` (IN/LC, PreEQ, PostEQ, PRE, POST, GRP), X Air `tap`. */
  type?: string
  tap?: string
}

/** Monitor and FX sends: each channel's send into a bus. AI Mixing: /mixing-sends. */
export function setSends(
  sends: SendInput[],
  writer: ToolWriter,
): Promise<TrackedResult> {
  return writeChanges(
    sends.flatMap(({ channel, bus, ...values }) =>
      fieldChanges({ kind: 'send', channel, bus }, values),
    ),
    writer,
  )
}
