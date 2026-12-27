import { getSetting } from '../../settings'

/** A list of names kept in this computer's settings (app_settings, never synced); empty when there is none. */
export function readList(key: string): string[] {
  const value = getSetting('app_settings', key)?.value
  return value ? (JSON.parse(value) as string[]) : []
}
