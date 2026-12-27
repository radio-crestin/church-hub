import {
  contentSceneKey,
  presentationKey,
  STREAM_START_SCENE,
  STREAM_STOP_SCENE,
} from '../constants'
import type { SettingWhat } from '../service/saveSetting'

/** The key the list gives an automation that is a setting of Church Hub, set up already or not. */
export function settingKey(what: SettingWhat): string {
  switch (what.kind) {
    case 'presentationStart':
      return presentationKey('start', what.scheduleId)
    case 'presentationStop':
      return presentationKey('stop', what.scheduleId)
    case 'presentationAppStart':
      return presentationKey('appStart', what.scheduleId)
    case 'presentationDays':
      return presentationKey('days', what.scheduleId)
    case 'contentScene':
      return contentSceneKey(what.content)
    case 'streamStartScene':
      return STREAM_START_SCENE
    case 'streamStopScene':
      return STREAM_STOP_SCENE
  }
}
