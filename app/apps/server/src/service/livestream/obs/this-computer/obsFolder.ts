import { statSync } from 'node:fs'
import { join } from 'node:path'

import { userAppsFolder } from '../../../../utils/userAppsFolder'
import { userHome } from '../../../../utils/userHome'

/** On Linux an OBS from Flathub or the Snap Store keeps its settings in a folder of its own. */
const linuxFolders = () => [
  join(userHome(), '.var/app/com.obsproject.Studio/config/obs-studio'),
  join(userHome(), 'snap/obs-studio/current/.config/obs-studio'),
]

/** When OBS last wrote its settings there; null: no OBS was opened with this folder. */
function usedAt(folder: string): number | null {
  const file = statSync(join(folder, 'global.ini'), { throwIfNoEntry: false })
  return file ? file.mtimeMs : null
}

/** Where the OBS of this computer keeps its settings: of two, the one used last. Null: none was ever opened here. */
export function obsFolder(): string | null {
  const folders = [
    join(userAppsFolder('config'), 'obs-studio'),
    ...(process.platform === 'linux' ? linuxFolders() : []),
  ]
  const used = folders
    .map((folder) => ({ folder, at: usedAt(folder) }))
    .filter((found) => found.at !== null)
    .sort((a, b) => Number(b.at) - Number(a.at))
  return used[0]?.folder ?? null
}
