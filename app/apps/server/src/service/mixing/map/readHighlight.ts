import { HIGHLIGHT_TTL_MS, mapState } from './mapState'
import type { MapHighlight } from './types'
import { readProposal } from '../proposals/store/readProposal'

/** The highlight on screen now, with its proposal as it stands, or null (none, or older than ten minutes). */
export function readHighlight(): MapHighlight | null {
  const current = mapState.current
  if (current && Date.now() - current.at > HIGHLIGHT_TTL_MS) {
    mapState.current = null
  }
  if (!mapState.current) return null
  const shown = mapState.current
  const proposal = shown.proposalId ? readProposal(shown.proposalId) : null
  return {
    ...shown,
    changes: proposal?.changes ?? [],
    status: proposal?.status ?? 'showing',
    groupId: proposal?.groupId ?? null,
    skipped: proposal?.skipped ?? 0,
  }
}
