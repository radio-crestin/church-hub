import { useCallback } from 'react'

import {
  usePresentTemporaryBiblePassage,
  usePresentTemporarySong,
} from '~/features/presentation'
import { useProposalMutations } from './useProposalMutations'
import type { Proposal } from '../types'

/**
 * "Present now": the song or passage goes on the screens through the
 * presentation's own temporary-content flow, then the proposal is marked
 * presented, for its proposer to see.
 */
export function usePresentProposal() {
  const presentSong = usePresentTemporarySong()
  const presentPassage = usePresentTemporaryBiblePassage()
  const { accept } = useProposalMutations()

  const present = useCallback(
    async (proposal: Proposal) => {
      const { target } = proposal
      if (target.kind === 'song') {
        await presentSong.mutateAsync({
          songId: target.songId,
          slideIndex: target.slideIndex ?? 0,
        })
      } else {
        await presentPassage.mutateAsync({
          ...target,
          verses: proposal.verses.map(({ verseId, verse, text }) => ({
            verseId,
            verse,
            text,
          })),
          currentVerseIndex: 0,
        })
      }
      await accept.mutateAsync({ id: proposal.id, outcome: 'presented' })
    },
    [presentSong, presentPassage, accept],
  )

  const isPending =
    presentSong.isPending || presentPassage.isPending || accept.isPending
  return { present, isPending }
}
