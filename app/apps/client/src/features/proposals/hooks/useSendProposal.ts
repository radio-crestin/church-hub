import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useProposalMutations } from './useProposalMutations'
import { ProposalRequestError } from '../service/proposalsApi'
import type { ProposalTargetInput } from '../types'

/** Sends a proposal and says how it went: sent, too many, or failed. */
export function useSendProposal() {
  const { t } = useTranslation('proposals')
  const { showToast } = useToast()
  const { create } = useProposalMutations()

  const send = useCallback(
    async (target: ProposalTargetInput, note: string) => {
      try {
        await create.mutateAsync({ target, note: note.trim() || undefined })
        showToast(t('sent'), 'success')
        return true
      } catch (error) {
        const tooMany =
          error instanceof ProposalRequestError && error.status === 429
        showToast(tooMany ? t('tooMany') : t('failed'), 'error')
        return false
      }
    },
    [create, showToast, t],
  )

  return { send, isPending: create.isPending }
}
