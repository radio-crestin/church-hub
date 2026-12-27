import { MUSIC_FADE } from './musicFadeKey'
import { switchHere } from './switchHere'
import {
  getPlayerState,
  setMusicSettings,
  setStartAtZeroVolume,
} from '../../music-player/mpv-player'
import { readSwitchedOff } from '../gate/switchedOff'
import type { AutomationProvider } from '../list/types'

/** What the music player does by itself around Stop and at the start. */
export const musicProvider: AutomationProvider = {
  kind: 'music',
  type: 'screens',
  view: ['music.use'],
  change: 'music.use',
  keepsRunning: true,
  list: () => {
    const { stopFadeSeconds, zeroVolumeAfterStop, startAtZeroVolume } =
      getPlayerState()
    return [
      ...(stopFadeSeconds > 0
        ? [
            {
              key: MUSIC_FADE,
              what: { kind: 'musicFade' as const, seconds: stopFadeSeconds },
              enabled: !readSwitchedOff().has(MUSIC_FADE),
              problems: [],
            },
          ]
        : []),
      {
        key: 'music:zeroAfterStop',
        what: { kind: 'musicZeroAfterStop' },
        enabled: zeroVolumeAfterStop,
        problems: [],
      },
      {
        key: 'music:startAtZero',
        what: { kind: 'musicStartAtZero' },
        enabled: startAtZeroVolume,
        problems: [],
      },
    ]
  },
  setEnabled: async (key, enabled) => {
    if (key === 'music:startAtZero') setStartAtZeroVolume(enabled)
    else if (key === 'music:zeroAfterStop') {
      await setMusicSettings({ zeroVolumeAfterStop: enabled })
    } else switchHere(key, enabled)
  },
}
