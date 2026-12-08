import { lazy, Suspense } from 'react'

import type { InsertSlideModalProps } from './InsertSlideModal'

const InsertSlideModal = lazy(() =>
  import('./InsertSlideModal').then((module) => ({
    default: module.InsertSlideModal,
  })),
)

/**
 * The slide dialog, mounted while open: its text editor (tiptap, the
 * largest part of a schedule's code) loads when it first opens, not with
 * every page that can add a slide. It sets itself up on each opening.
 */
export function InsertSlideModalWhenOpen(props: InsertSlideModalProps) {
  if (!props.isOpen) return null
  return (
    <Suspense fallback={null}>
      <InsertSlideModal {...props} />
    </Suspense>
  )
}
