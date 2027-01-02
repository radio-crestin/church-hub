import { useMutation, useQueryClient } from '@tanstack/react-query'

import { onServerChange } from '~/features/app-runtime/service/serverChange'
import { createLogger } from '~/utils/logger'
import { presentationStateQueryKey } from './usePresentationState'
import { usePresentProblemToast } from './usePresentProblemToast'
import {
  clearSlide,
  clearTemporaryContent,
  navigateQueueSlide,
  navigateTemporary,
  presentGalleryMedia,
  presentTemporaryAnnouncement,
  presentTemporaryBible,
  presentTemporaryBiblePassage,
  presentTemporaryScene,
  presentTemporarySong,
  presentTemporaryVerseteTineri,
  showSlide,
  stopPresentation,
  updatePresentationState,
} from '../service/presentation'
import type { PresentationState } from '../types'

const logger = createLogger('app:presentation:controls')

/**
 * Generates a unique, monotonically increasing timestamp.
 * Handles rapid calls within the same millisecond by incrementing.
 */
let lastRequestTimestamp = 0
function getUniqueTimestamp(): number {
  const now = Date.now()
  // If called within the same millisecond, increment to ensure uniqueness
  if (now <= lastRequestTimestamp) {
    lastRequestTimestamp++
    return lastRequestTimestamp
  }
  lastRequestTimestamp = now
  return now
}

/**
 * Promise queue for serializing navigation requests.
 * Ensures each navigation completes before the next one starts,
 * preventing race conditions where multiple requests read stale state.
 */
let navigationQueue: Promise<unknown> = Promise.resolve()

/**
 * Tracks the last applied updatedAt timestamp.
 * Shared between HTTP responses and WebSocket to ensure consistent ordering.
 */
let lastAppliedUpdatedAt = 0

onServerChange({
  settled: () => navigationQueue,
  forget: () => {
    resetNavigationTracking()
    lastAppliedUpdatedAt = 0
  },
})

/**
 * Helper to update presentation state only if the new state is newer.
 * Uses server's updatedAt (which is monotonically increasing) for ordering.
 * Exported so WebSocket handler can use the same logic.
 * Returns true if the state was applied, false if it was stale.
 */
export function updateStateIfNewer(
  queryClient: ReturnType<typeof useQueryClient>,
  newState: PresentationState,
): boolean {
  // Only apply if this state is newer or equal to the last applied.
  // Using >= so WebSocket updates with the same timestamp as the HTTP response
  // can still apply (they may carry additional state like sidebar updates).
  if (newState.updatedAt >= lastAppliedUpdatedAt) {
    logger.debug(
      `Applying state update: updatedAt=${newState.updatedAt}, isHidden=${newState.isHidden}, lastApplied=${lastAppliedUpdatedAt}`,
    )
    lastAppliedUpdatedAt = newState.updatedAt
    queryClient.setQueryData(presentationStateQueryKey, newState)
    return true
  }
  logger.debug(
    `Rejecting stale state: updatedAt=${newState.updatedAt} < lastApplied=${lastAppliedUpdatedAt}`,
  )
  return false
}

/**
 * Helper to set presentation state from mutation responses.
 * CRITICAL: Only applies state if it's newer than the last applied state.
 * This prevents stale HTTP responses (arriving out of order) from overwriting
 * newer state during rapid show -> hide -> show cycles.
 */
export function setStateFromMutation(
  queryClient: ReturnType<typeof useQueryClient>,
  newState: PresentationState,
): void {
  logger.debug(
    `Mutation setting state: updatedAt=${newState.updatedAt}, isHidden=${newState.isHidden}, prev lastApplied=${lastAppliedUpdatedAt}`,
  )
  // Only apply state if this is newer than the last applied
  // This prevents stale HTTP responses from overwriting newer state
  if (newState.updatedAt > lastAppliedUpdatedAt) {
    lastAppliedUpdatedAt = newState.updatedAt
    queryClient.setQueryData(presentationStateQueryKey, newState)
    logger.debug(
      `Mutation state APPLIED: updatedAt=${newState.updatedAt}, isHidden=${newState.isHidden}`,
    )
  } else {
    logger.debug(
      `Mutation state REJECTED (stale): ${newState.updatedAt} <= ${lastAppliedUpdatedAt}`,
    )
  }
}

/**
 * Reset the tracking when presenting new content.
 *
 * `lastAppliedUpdatedAt` stays: the server's stamps keep rising across
 * presents, and zeroing it let a present's late answer overwrite the newer
 * state its broadcast (or a later present) had already applied, putting an
 * older verse back in the preview while the projector showed the newer one.
 */
export function resetNavigationTracking(): void {
  lastRequestTimestamp = 0
  navigationQueue = Promise.resolve()
}

/**
 * Get the last applied updatedAt timestamp for debugging.
 */
export function getLastAppliedUpdatedAt(): number {
  return lastAppliedUpdatedAt
}

export function useStopPresentation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => {
      logger.info('Stop presentation requested')
      return stopPresentation()
    },
    onSuccess: async (data: PresentationState) => {
      // Cancel any in-flight queries to prevent them from overwriting our update
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      setStateFromMutation(queryClient, data)
    },
  })
}

export function useClearSlide() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()

  return useMutation({
    mutationFn: () => {
      logger.info('Clear slide requested')
      return clearSlide()
    },
    onSuccess: async (data: PresentationState) => {
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      setStateFromMutation(queryClient, data)
    },
    onError,
  })
}

export function useShowSlide() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()

  return useMutation({
    mutationFn: () => {
      logger.info('Show slide requested')
      return showSlide()
    },
    onSuccess: async (data: PresentationState) => {
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      setStateFromMutation(queryClient, data)
    },
    onError,
  })
}

export function useUpdatePresentationState() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updatePresentationState,
    onSuccess: async (data: PresentationState) => {
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      setStateFromMutation(queryClient, data)
    },
  })
}

export function useNavigateQueueSlide() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (direction: 'next' | 'prev') => {
      logger.info(`Navigate queue slide: ${direction}`)
      return navigateQueueSlide(direction)
    },
    onSuccess: async (data: PresentationState) => {
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      updateStateIfNewer(queryClient, data)
    },
  })
}

// ============================================================================
// TEMPORARY CONTENT HOOKS (bypasses queue for instant display)
// ============================================================================

export function usePresentTemporaryBible() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()

  return useMutation({
    mutationFn: presentTemporaryBible,
    onSuccess: async (data: PresentationState) => {
      // Reset tracking when presenting new content
      resetNavigationTracking()
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      // Use setStateFromMutation to update lastAppliedUpdatedAt after reset
      setStateFromMutation(queryClient, data)
    },
    onError,
  })
}

export function usePresentTemporarySong() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()

  return useMutation({
    mutationFn: presentTemporarySong,
    onMutate: async () => {
      // Cancel any in-flight queries to prevent them from overwriting our update
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
    },
    onSuccess: (data: PresentationState) => {
      // Reset tracking when presenting new content
      resetNavigationTracking()
      // Use setStateFromMutation to update lastAppliedUpdatedAt after reset
      setStateFromMutation(queryClient, data)
    },
    onError,
  })
}

export function useNavigateTemporary() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: { direction: 'next' | 'prev' }) => {
      // Chain this navigation to the queue to ensure sequential processing
      // This prevents race conditions where multiple requests read stale state
      const navigationPromise = navigationQueue.then(() =>
        navigateTemporary({
          direction: input.direction,
          requestTimestamp: getUniqueTimestamp(),
        }),
      )
      // Update the queue to wait for this navigation to complete
      // Use .catch to prevent queue from breaking on errors
      navigationQueue = navigationPromise.catch(() => {})
      return navigationPromise
    },
    onSuccess: async (data: PresentationState) => {
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      updateStateIfNewer(queryClient, data)
    },
  })
}

export function useClearTemporaryContent() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()

  return useMutation({
    mutationFn: clearTemporaryContent,
    onSuccess: async (data: PresentationState) => {
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      setStateFromMutation(queryClient, data)
    },
    onError,
  })
}

export function usePresentTemporaryAnnouncement() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()

  return useMutation({
    mutationFn: presentTemporaryAnnouncement,
    onSuccess: async (data: PresentationState) => {
      // Reset tracking when presenting new content
      resetNavigationTracking()
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      // Use setStateFromMutation to update lastAppliedUpdatedAt after reset
      setStateFromMutation(queryClient, data)
    },
    onError,
  })
}

export function usePresentTemporaryBiblePassage() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()

  return useMutation({
    mutationFn: presentTemporaryBiblePassage,
    onSuccess: async (data: PresentationState) => {
      // Reset tracking when presenting new content
      resetNavigationTracking()
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      // Use setStateFromMutation to update lastAppliedUpdatedAt after reset
      setStateFromMutation(queryClient, data)
    },
    onError,
  })
}

export function usePresentTemporaryVerseteTineri() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()

  return useMutation({
    mutationFn: (
      input: Parameters<typeof presentTemporaryVerseteTineri>[0],
    ) => {
      const presented = presentTemporaryVerseteTineri(input)
      // Next pressed while it starts steps the slideshow, not what it replaces.
      navigationQueue = presented.catch(() => {})
      return presented
    },
    onSuccess: async (data: PresentationState) => {
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      // Use setStateFromMutation to update lastAppliedUpdatedAt after reset
      setStateFromMutation(queryClient, data)
    },
    onError,
  })
}

export function usePresentTemporaryScene() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()

  return useMutation({
    mutationFn: presentTemporaryScene,
    onSuccess: async (data: PresentationState) => {
      // Reset tracking when presenting new content
      resetNavigationTracking()
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      // Use setStateFromMutation to update lastAppliedUpdatedAt after reset
      setStateFromMutation(queryClient, data)
    },
    onError,
  })
}

export function usePresentGalleryMedia() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()

  return useMutation({
    mutationFn: presentGalleryMedia,
    onSuccess: async (data: PresentationState) => {
      resetNavigationTracking()
      await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
      setStateFromMutation(queryClient, data)
    },
    onError,
  })
}
