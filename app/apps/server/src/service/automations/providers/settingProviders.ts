import { isSettingOn, saveSettingSwitch } from './settingSwitch'
import { applyCountdownSetting } from '../../countdown/applyCountdownSetting'
import { COUNTDOWN_SETTING } from '../../countdown/countdownSetting'
import {
  getAutoUpdateSongs,
  setAutoUpdateSongs,
} from '../../song-sources/updates/sourceUpdatesStore'
import type { AutomationProvider } from '../list/types'

const BIBLE_PRESENT_SETTING = 'bible_auto_present_on_select'

const only = (
  key: string,
  what: { kind: 'biblePresent' | 'countdown' | 'songUpdates' },
  enabled: boolean,
) => [{ key, what, enabled, problems: [] }]

/** A chosen verse goes on screen at once. */
export const biblePresentProvider: AutomationProvider = {
  kind: 'biblePresent',
  type: 'screens',
  view: ['settings.view'],
  change: 'settings.edit',
  keepsRunning: true,
  list: () =>
    only(
      'biblePresent',
      { kind: 'biblePresent' },
      isSettingOn(BIBLE_PRESENT_SETTING),
    ),
  setEnabled: (_, on) => saveSettingSwitch(BIBLE_PRESENT_SETTING, on),
}

/** The countdown before the service, and what it does at zero. */
export const countdownProvider: AutomationProvider = {
  kind: 'countdown',
  type: 'presentations',
  view: ['settings.view'],
  change: 'settings.edit',
  keepsRunning: true,
  list: () =>
    only('countdown', { kind: 'countdown' }, isSettingOn(COUNTDOWN_SETTING)),
  setEnabled: (_, on) => {
    saveSettingSwitch(COUNTDOWN_SETTING, on)
    applyCountdownSetting()
  },
}

/** New and corrected songs from the church's sources. */
export const songUpdatesProvider: AutomationProvider = {
  kind: 'songUpdates',
  type: 'background',
  view: ['settings.view'],
  change: 'settings.edit',
  list: () =>
    only('songUpdates', { kind: 'songUpdates' }, getAutoUpdateSongs()),
  setEnabled: (_, on) => setAutoUpdateSongs(on),
}
