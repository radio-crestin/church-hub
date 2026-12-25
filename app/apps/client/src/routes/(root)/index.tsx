import { createFileRoute, redirect } from '@tanstack/react-router'

import { isPhoneWithoutPc } from '~/features/app-runtime'
import { getKioskSettingsSync } from '~/features/kiosk'

export const Route = createFileRoute('/(root)/')({
  beforeLoad: () => {
    // Synchronous read from localStorage - no await needed
    const settings = getKioskSettingsSync()

    if (settings.enabled) {
      if (settings.startupPage.type === 'screen') {
        throw redirect({
          to: '/screen/$screenId',
          params: { screenId: String(settings.startupPage.screenId) },
        })
      } else if (settings.startupPage.path) {
        throw redirect({ to: settings.startupPage.path })
      }
    }

    // The control room, unless its projector is out of reach.
    throw redirect({ to: isPhoneWithoutPc() ? '/songs' : '/present' })
  },
})
