import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'

import type { ProposalTarget } from '../types'
import { passageSearch } from '../utils/passageSearch'

/**
 * "Open": the proposed song's page or the passage in the Bible, to look at
 * it first. Nothing goes on the screens.
 */
export function useOpenProposal() {
  const navigate = useNavigate()
  return useCallback(
    async (target: ProposalTarget) => {
      if (target.kind === 'song') {
        await navigate({
          to: '/songs/$songId',
          params: { songId: String(target.songId) },
        })
        return
      }
      await navigate({ to: '/bible', search: await passageSearch(target) })
    },
    [navigate],
  )
}
