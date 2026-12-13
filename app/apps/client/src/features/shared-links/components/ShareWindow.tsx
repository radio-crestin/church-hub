import { useId } from 'react'

import { ShareFlow } from './ShareFlow'
import { useShareKinds } from '../hooks/useShareKinds'
import type { ShareStart } from '../types'

/** "Share" alone in a window, to move to another monitor. */
export function ShareWindow({ start }: { start: ShareStart }) {
  const titleId = useId()
  if (useShareKinds().length === 0) return null
  return (
    <main
      aria-labelledby={titleId}
      data-testid="share-window"
      className="mx-auto w-full max-w-md rounded-xl border border-line bg-panel"
    >
      <ShareFlow start={start} titleId={titleId} />
    </main>
  )
}
