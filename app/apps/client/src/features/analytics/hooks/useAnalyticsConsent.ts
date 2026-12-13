import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { applyConsent } from '~/posthog'
import {
  type AnalyticsConsent,
  fetchConsent,
  saveConsent,
} from '../services/analyticsConsent'
import {
  answerIn,
  answersAsComputer,
  getLocalAnswer,
  saveAnswer,
} from '../services/deviceAnswer'
import { USAGE_DATA_ANSWER_KEY } from '../services/usageDataAnswerKey'

const CONSENT_KEY = ['analytics', 'consent']
const LOCAL_ANSWER_KEY = ['analytics', 'local-answer']

/**
 * The installation's switch (for every device) and this device's own answer,
 * with ways to change them; PostHog follows both at once.
 */
export function useAnalyticsConsent() {
  const queryClient = useQueryClient()
  const { data: consent, isLoading } = useQuery({
    queryKey: CONSENT_KEY,
    queryFn: fetchConsent,
  })
  // Re-read when changed here, so every component using it agrees.
  const { data: localAnswer = null } = useQuery({
    queryKey: LOCAL_ANSWER_KEY,
    queryFn: getLocalAnswer,
    enabled: !answersAsComputer(),
  })
  // Answered in another window of this device: the prompt goes there too.
  // (A change on the server comes over the WebSocket.)
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== USAGE_DATA_ANSWER_KEY) return
      queryClient.invalidateQueries({ queryKey: LOCAL_ANSWER_KEY })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [queryClient])

  const applied = (next: AnalyticsConsent) => {
    queryClient.setQueryData(CONSENT_KEY, next)
    queryClient.setQueryData(LOCAL_ANSWER_KEY, getLocalAnswer())
    applyConsent(next)
  }
  const switchChange = useMutation({
    mutationFn: saveConsent,
    onSuccess: applied,
  })
  const answerChange = useMutation({
    mutationFn: saveAnswer,
    onSuccess: applied,
  })

  return {
    enabled: consent?.enabled ?? false,
    answer: answersAsComputer() ? answerIn(consent ?? null) : localAnswer,
    isLoading,
    isSaving: switchChange.isPending || answerChange.isPending,
    setEnabled: switchChange.mutateAsync,
    setAnswer: answerChange.mutateAsync,
  }
}
