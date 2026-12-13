import { useMemo } from 'react'

import { SharedScreenViewer } from '~/features/shared-screens/viewer/SharedScreenViewer'
import { AppExitButton } from './AppExitButton'
import { trustedWatchTarget } from '../service/trustedWatchTarget'

/** A shared screen's link in the phone app (`/watch#c=…`): the web app's viewer. */
export function AppWatchPage() {
  const target = useMemo(
    () => trustedWatchTarget(new URL(window.location.href)),
    [],
  )
  return <SharedScreenViewer target={target} exitButton={<AppExitButton />} />
}
