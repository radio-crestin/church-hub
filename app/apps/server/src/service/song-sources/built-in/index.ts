import bcevBaicoi from './bcev-baicoi.json'
import cantariCrestine from './cantari-crestine.json'
import resurseCrestine from './resurse-crestine.json'
import type { SongSourceConfig } from '../types'

/**
 * The song sources shipped with the app, in the order they are listed, one
 * config file each. Adding a source = add its JSON file and list it here.
 * Imported (not read from disk) so the compiled sidecar embeds them; the
 * backend lists them too (churchhub-backend's Dockerfile copies this folder).
 */
export const BUILT_IN_SONG_SOURCE_CONFIGS = [
  resurseCrestine,
  bcevBaicoi,
  cantariCrestine,
] as SongSourceConfig[]
