import { useId } from 'react'

import { useHasPermission } from '~/ui/PermissionGate'
import { ShareScreenPanel } from './ShareScreenPanel'

interface ShareScreenWindowProps {
  screenId: number
  onScreenChange: (screenId: number) => void
}

/** The share panel alone in a window, to move to another monitor. */
export function ShareScreenWindow({
  screenId,
  onScreenChange,
}: ShareScreenWindowProps) {
  const titleId = useId()
  if (!useHasPermission('displays.edit')) return null
  return (
    <main
      aria-labelledby={titleId}
      data-testid="share-screen-window"
      className="mx-auto w-full max-w-md rounded-xl border border-line bg-panel"
    >
      <ShareScreenPanel
        screenId={screenId}
        onScreenChange={onScreenChange}
        titleId={titleId}
      />
    </main>
  )
}
