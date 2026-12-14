import type { MixValue } from '../types'

/** Whether mix values change what the room hears: a channel's or the main mix's mute or fader. */
export const affectsRoom = (values: MixValue[]) =>
  values.some(
    ({ target }) => target.kind === 'channel' || target.kind === 'main',
  )
