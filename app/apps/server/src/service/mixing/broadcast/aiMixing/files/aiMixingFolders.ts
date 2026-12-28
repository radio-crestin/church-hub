import { join } from 'node:path'

import { userAppsFolder } from '../../../../../utils/userAppsFolder'

/** The app's folder names, the installed app's first; `ai-mixing` is where it runs from its source. */
const NAMES = ['io.bringes.ai-mixing', 'ai-mixing']

/** The folders AI Mixing keeps its setup (or its data: the recordings) in on this computer, whether they are there or not. */
export function aiMixingFolders(kind: 'config' | 'data' = 'config'): string[] {
  return NAMES.map((name) => join(userAppsFolder(kind), name))
}
