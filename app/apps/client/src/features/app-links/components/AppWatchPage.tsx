import { useMemo } from 'react'

import { parseWatchUrl } from '~/features/shared-screens/viewer/parseWatchUrl'
import { SharedScreenViewer } from '~/features/shared-screens/viewer/SharedScreenViewer'
import { AppExitButton } from './AppExitButton'

/** A shared screen's link in the phone app (`/watch#c=…`): the web app's viewer. */
export function AppWatchPage() {
  const target = useMemo(
    () => parseWatchUrl(new URL(window.location.href)) ?? 'invalid',
    [],
  )
  return <SharedScreenViewer target={target} exitButton={<AppExitButton />} />
}
