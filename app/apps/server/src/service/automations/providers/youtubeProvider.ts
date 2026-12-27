import { switchHere } from './switchHere'
import { YOUTUBE_TEXT } from './youtubeTextKey'
import type { YouTubeConfig } from '../../livestream/types'
import {
  getYouTubeConfig,
  updateYouTubeConfig,
} from '../../livestream/youtube/config'
import { readSwitchedOff } from '../gate/switchedOff'
import type { AutomationDraft, AutomationProvider } from '../list/types'

/** What YouTube does with a livestream by itself, each a switch of the YouTube settings. */
const SWITCHES = {
  'youtube:start': { kind: 'youtubeStart', setting: 'enableAutoStart' },
  'youtube:stop': { kind: 'youtubeStop', setting: 'enableAutoStop' },
} as const

type YoutubeKey = keyof typeof SWITCHES

/** What the YouTube settings write in the description, as full texts or in its timeline. */
const writtenKinds = (config: YouTubeConfig) => ({
  verses: config.descriptionVerses || config.timelineVerses,
  songs: config.descriptionSongs || config.timelineSongs,
})

/** Switching it off here keeps what the YouTube settings choose. */
function textAutomation(config: YouTubeConfig): AutomationDraft {
  const { verses, songs } = writtenKinds(config)
  return {
    key: YOUTUBE_TEXT,
    what: { kind: 'youtubeText', verses, songs },
    enabled: (verses || songs) && !readSwitchedOff().has(YOUTUBE_TEXT),
    problems: [],
  }
}

/** With nothing chosen in the YouTube settings, turning it on chooses the verses, as a new church has them. */
async function switchText(enabled: boolean): Promise<void> {
  const { verses, songs } = writtenKinds(await getYouTubeConfig())
  if (enabled && !verses && !songs) {
    await updateYouTubeConfig({ descriptionVerses: true, timelineVerses: true })
  }
  switchHere(YOUTUBE_TEXT, enabled)
}

export const youtubeProvider: AutomationProvider = {
  kind: 'youtube',
  type: 'scenes',
  view: ['settings.view', 'livestream.use'],
  change: 'settings.edit',
  keepsRunning: true,
  list: async () => {
    const config = await getYouTubeConfig()
    return [
      ...(Object.keys(SWITCHES) as YoutubeKey[]).map((key) => ({
        key,
        what: { kind: SWITCHES[key].kind },
        enabled: config[SWITCHES[key].setting],
        problems: [],
      })),
      textAutomation(config),
    ]
  },
  setEnabled: async (key, enabled) => {
    if (key === YOUTUBE_TEXT) return switchText(enabled)
    await updateYouTubeConfig({
      [SWITCHES[key as YoutubeKey].setting]: enabled,
    })
  },
}
