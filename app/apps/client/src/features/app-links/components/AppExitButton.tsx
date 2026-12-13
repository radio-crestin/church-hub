import { useTranslation } from 'react-i18next'

import { BackButton } from '~/ui/button/BackButton'
import { leaveToApp } from '../service/leaveToApp'

/** On a shared song or screen in the phone app, the way back to the app. */
export function AppExitButton() {
  const { t } = useTranslation('publicApp')
  return (
    <BackButton
      destination={t('appName')}
      onClick={leaveToApp}
      testId="app-link-exit"
    />
  )
}
