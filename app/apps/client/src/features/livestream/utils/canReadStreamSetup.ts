import { hasPcMedia } from '~/features/app-runtime'

/**
 * The broadcast and OBS's scenes are the church PC's (its OBS and YouTube
 * account, or the demo's stand-ins), read only by who may see the settings:
 * the server refuses anyone else.
 */
export function canReadStreamSetup(canViewSettings: boolean): boolean {
  return hasPcMedia() && canViewSettings
}
