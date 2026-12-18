import { takeScene } from '../scenes/takeSnapshot'
import type { MixScene } from '../scenes/types'

/**
 * Keeps what the console holds now as a snapshot (Capture is the same with
 * `capture`). AI Mixing: osc_take_snapshot, /osc-snapshot.
 */
export function takeSnapshot(
  input: { name?: string; capture?: boolean } = {},
): Promise<MixScene> {
  return takeScene({
    kind: 'snapshot',
    name: input.name,
    origin: input.capture ? 'capture' : 'manual',
  })
}
