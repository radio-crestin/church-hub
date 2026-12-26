import { join } from 'node:path'

import { userHome } from '../../../../../utils/userHome'

/** Linux keeps an app's settings and its data in two places; Windows and macOS in one. */
const LINUX = {
  config: ['XDG_CONFIG_HOME', '.config'],
  data: ['XDG_DATA_HOME', join('.local', 'share')],
} as const

/** Where this computer's apps keep their settings or data; `CHURCH_HUB_USER_HOME` moves it with the home (the e2e servers). */
export function userAppsFolder(kind: keyof typeof LINUX): string {
  const home = userHome()
  const moved = process.env.CHURCH_HUB_USER_HOME !== undefined
  if (process.platform === 'win32') {
    const roaming = join(home, 'AppData', 'Roaming')
    return moved ? roaming : (process.env.APPDATA ?? roaming)
  }
  if (process.platform === 'darwin') {
    return join(home, 'Library', 'Application Support')
  }
  const [variable, fallback] = LINUX[kind]
  return (!moved && process.env[variable]) || join(home, fallback)
}
