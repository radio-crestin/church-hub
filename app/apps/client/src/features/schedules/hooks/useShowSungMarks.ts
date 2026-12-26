import { useAppSettingSwitch } from '~/hooks/useAppSettingSwitch'
import { SHOW_SUNG_MARKS_SETTING } from '../../../../../server/src/service/schedules/sungMarksSetting'

/**
 * Whether each item of a presentation shows its "sung / read" circle. Off by
 * default; the marks themselves are kept either way.
 */
export const useShowSungMarks = () =>
  useAppSettingSwitch(SHOW_SUNG_MARKS_SETTING)
