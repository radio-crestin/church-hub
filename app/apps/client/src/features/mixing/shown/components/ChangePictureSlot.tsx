import { lazy, Suspense } from 'react'

import type { MixState } from '../../types'
import type { PictureSpec } from '../types'

// The pictures cost nothing until a row is opened.
const ChangePicture = lazy(() => import('./ChangePicture'))

interface ChangePictureSlotProps {
  spec: PictureSpec
  mix: MixState | undefined
}

/** Under an opened row: its control, before → after, loaded on the first open. */
export function ChangePictureSlot({ spec, mix }: ChangePictureSlotProps) {
  return (
    <div className="pb-2 pt-1">
      <Suspense fallback={<div className="h-28" />}>
        <ChangePicture spec={spec} mix={mix} />
      </Suspense>
    </div>
  )
}
