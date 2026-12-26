import {
  getYouTubeConfig,
  updateYouTubeConfig,
} from '../../livestream/youtube/config'
import type { AutomationProvider } from '../list/types'

/** What a livestream does on YouTube by itself, each a switch of the YouTube settings. */
const SWITCHES = {
  'youtube:start': { kind: 'youtubeStart', setting: 'enableAutoStart' },
  'youtube:stop': { kind: 'youtubeStop', setting: 'enableAutoStop' },
  'youtube:chapters': {
    kind: 'youtubeChapters',
    setting: 'descriptionChapters',
  },
} as const

type YoutubeKey = keyof typeof SWITCHES

export const youtubeProvider: AutomationProvider = {
  kind: 'youtube',
  type: 'scenes',
  view: ['settings.view', 'livestream.use'],
  change: 'settings.edit',
  keepsRunning: true,
  list: async () => {
    const config = await getYouTubeConfig()
    return (Object.keys(SWITCHES) as YoutubeKey[]).map((key) => ({
      key,
      what: { kind: SWITCHES[key].kind },
      enabled: Boolean(config[SWITCHES[key].setting]),
      problems: [],
    }))
  },
  setEnabled: async (key, enabled) => {
    await updateYouTubeConfig({
      [SWITCHES[key as YoutubeKey].setting]: enabled,
    })
  },
}
