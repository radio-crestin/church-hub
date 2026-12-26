import type { LayerRef } from './types'

/** Every Mixing query starts with this key: a `mixing_changed` ping re-fetches them all. */
export const MIXING_QUERY_KEY = ['mixing'] as const

export const MIXING_STATUS_QUERY_KEY = ['mixing', 'status'] as const

export const MIX_STATE_QUERY_KEY = ['mixing', 'state'] as const

export const MIX_CHANGES_QUERY_KEY = ['mixing', 'changes'] as const

/** Changes read per page of the Changes drawer. */
export const CHANGES_PAGE_SIZE = 50

/** The fader's range in dB: -90 is -∞ (off), +10 the top of the travel. */
export const MIN_DB = -90
export const MAX_DB = 10

export const MIX_LAYERS_QUERY_KEY = ['mixing', 'mixes'] as const

export const FOLLOW_STATUS_QUERY_KEY = ['mixing', 'following'] as const

/** The default mix: the layer under every override. */
export const DEFAULT_LAYER: LayerRef = { scope: 'default', key: '' }

export const MIXING_SAFETY_QUERY_KEY = ['mixing', 'safety'] as const

/** A console block's parameters: `['mixing', 'params', <target key>]`. */
export const MIX_PARAMS_QUERY_KEY = ['mixing', 'params'] as const

export const SAVED_CONSOLES_QUERY_KEY = ['mixing', 'consoles'] as const

/** The consoles and the virtual mixer with their configurations (the mixer picker), kept fresh by the `mixers`, `changes` and `consoles` pings. */
export const MIXERS_QUERY_KEY = ['mixing', 'mixers'] as const

/** A recording's waveform, by its id: read again when a `waveform` ping names it. */
export const RECORDING_WAVEFORM_QUERY_KEY = [
  ...MIXING_QUERY_KEY,
  'recordingWaveform',
] as const

/** The strip soloed alone on the phones (Listen), kept fresh by the `mixing_changed` ping. */
export const LISTEN_QUERY_KEY = ['mixing', 'listen'] as const

/** The chosen console's solo loop and whether it is safe (Settings › Devices). */
export const SOLO_LOOP_QUERY_KEY = ['mixing', 'solo-loop'] as const

/** Monitor audio's mixes (where each is on USB, the solo loop) and who listens. */
export const MONITOR_QUERY_KEY = ['mixing', 'monitor'] as const

/** Snapshots and console backups: `['mixing', 'scenes', <filter>]`. */
export const MIX_SCENES_QUERY_KEY = ['mixing', 'scenes'] as const

export const MIX_LOCATORS_QUERY_KEY = ['mixing', 'locators'] as const

/** A diff of the log or of scenes: read again when either changes. */
export const MIX_DIFF_QUERY_KEY = ['mixing', 'diff'] as const
