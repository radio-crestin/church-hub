import { useAppSettingSwitch } from '~/hooks/useAppSettingSwitch'
import { COUNTDOWN_SETTING } from '../../../../../server/src/service/countdown/countdownSetting'

/** Whether the church uses the countdown before the service; off by default. */
export const useCountdownSetting = () => useAppSettingSwitch(COUNTDOWN_SETTING)
