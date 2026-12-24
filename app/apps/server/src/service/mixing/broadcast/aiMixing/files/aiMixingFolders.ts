import { join } from 'node:path'

import { userHome } from '../../../../../utils/userHome'

/** The app's folder names, the installed app's first; `ai-mixing` is where it runs from its source. */
const NAMES = ['io.bringes.ai-mixing', 'ai-mixing']

/** Where this computer's apps keep their settings; `CHURCH_HUB_USER_HOME` moves it with the home (the e2e servers). */
function settingsRoot(): string {
  const home = userHome()
  const moved = process.env.CHURCH_HUB_USER_HOME !== undefined
  if (process.platform === 'win32') {
    const roaming = join(home, 'AppData', 'Roaming')
    return moved ? roaming : (process.env.APPDATA ?? roaming)
  }
  if (process.platform === 'darwin') {
    return join(home, 'Library', 'Application Support')
  }
  const config = join(home, '.config')
  return moved ? config : process.env.XDG_CONFIG_HOME || config
}

/** The folders AI Mixing keeps its setup in on this computer, whether they are there or not. */
export function aiMixingFolders(): string[] {
  return NAMES.map((name) => join(settingsRoot(), name))
}
