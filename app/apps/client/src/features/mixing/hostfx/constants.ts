import type { MixerFamily } from './types'

/** Every Host FX read: a `mixing_changed` ping with `what: 'hostfx'` reads them again. */
export const HOSTFX_QUERY_KEY = ['mixing', 'hostfx'] as const

export const hostFxKey = (...rest: unknown[]) =>
  [...HOSTFX_QUERY_KEY, ...rest] as const

/** What each console family offers a slot. */
export const MIXER_LIMITS: Record<
  MixerFamily,
  { buses: number; fxSends: number; channels: number; aux: boolean }
> = {
  xair: { buses: 6, fxSends: 4, channels: 16, aux: true },
  x32: { buses: 16, fxSends: 0, channels: 32, aux: false },
}

/** A channel name on the console holds 12 characters. */
export const NAME_LIMIT = 12

/** A browser item's effect id while it is dragged onto a slot. */
export const EFFECT_DRAG_TYPE = 'application/x-church-hub-effect'

/** Effects a slot's chain holds at most. */
export const MAX_CHAIN = 8
