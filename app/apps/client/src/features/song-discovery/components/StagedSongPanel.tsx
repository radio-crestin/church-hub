import { AlertTriangle } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useCategories } from '~/features/songs/hooks'
import { EmptyState } from '~/ui/page'
import { CandidateEditorPanel } from './CandidateEditorPanel'
import { useLackingSong } from '../hooks/useLackingSong'
import type { CandidateDraft, StagingItem } from '../types'
import { buildDraft } from '../utils/buildDraft'

interface StagedSongPanelProps {
  item: StagingItem
  /** The category its source's songs go to. */
  categoryName: string | undefined
  onDraftChange: (tempId: string, draft: CandidateDraft) => void
}

/** The opened song: read in full, then shown for review and changes. */
export function StagedSongPanel({
  item,
  categoryName,
  onDraftChange,
}: StagedSongPanelProps) {
  const { t } = useTranslation('songDiscovery')
  const { data: categories } = useCategories()
  const { data: song, isError } = useLackingSong(item)
  const categoryId =
    categories?.find((c) => c.name === categoryName)?.id ?? null
  const untouched = useMemo(
    () => (song ? buildDraft(song.candidate, categoryId) : null),
    [song, categoryId],
  )

  if (isError) {
    return (
      <EmptyState icon={AlertTriangle} title={t('error.openFailed')} panel />
    )
  }
  if (!song || !untouched) return <div aria-busy="true" />
  return (
    <CandidateEditorPanel
      tempId={item.tempId}
      draft={item.draft ?? untouched}
      similar={song.similar}
      onDraftChange={onDraftChange}
    />
  )
}
