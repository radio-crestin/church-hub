import { useBlocker } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'

import { useHoldUnsaved } from '~/features/app-runtime/hooks/useHoldUnsaved'
import { useKeptPage } from '~/features/kept-pages/hooks/useKeptPage'

interface UseUnsavedChangesGuardOptions {
  isDirty: boolean
}

/**
 * Asks before the user's changes are thrown away: the editor closed, or
 * another song opened in its place. Going to another page asks nothing, as
 * this one stays ready behind it with the changes in it.
 */
export function useUnsavedChangesGuard({
  isDirty,
}: UseUnsavedChangesGuardOptions) {
  const [showModal, setShowModal] = useState(false)
  const [pendingNavigation, setPendingNavigation] = useState<
    (() => void) | null
  >(null)

  const page = useKeptPage()
  const isClosing = useRef(false)
  const { proceed, reset, status, current, next } = useBlocker({
    shouldBlockFn: useCallback(
      ({ current, next }) =>
        isClosing.current || current.routeId === next.routeId,
      [],
    ),
    disabled: !isDirty,
    // Below, where starting over goes on without asking.
    enableBeforeUnload: false,
    withResolver: true,
  })

  useEffect(() => {
    if (!page || !isDirty) return
    page.hasUnsavedEditor = true
    return () => {
      // Hidden, the page still has them.
      if (page.isShown) page.hasUnsavedEditor = false
    }
  }, [page, isDirty])

  // Show modal when blocked
  useEffect(() => {
    if (status === 'blocked') {
      setShowModal(true)
      setPendingNavigation(() => proceed)
    }
  }, [status, proceed])

  useHoldUnsaved(isDirty)

  /** Closes the editor through `leave`, asking first when there are changes. */
  const close = useCallback(
    (leave: () => void) => {
      isClosing.current = isDirty
      leave()
    },
    [isDirty],
  )

  const handleCancel = useCallback(() => {
    isClosing.current = false
    setShowModal(false)
    setPendingNavigation(null)
    reset?.()
  }, [reset])

  const isLeaving = current?.routeId !== next?.routeId
  const handleDiscard = useCallback(() => {
    isClosing.current = false
    if (page && isLeaving) page.isDiscarded = true
    setShowModal(false)
    pendingNavigation?.()
    setPendingNavigation(null)
  }, [isLeaving, page, pendingNavigation])

  return {
    showModal,
    handleCancel,
    handleDiscard,
    close,
  }
}
