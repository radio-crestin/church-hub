import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import {
  SongDetailsSection,
  type SongMetadata,
} from '~/features/songs/components/SongDetailsSection'
import { SongTextEditor } from '~/features/songs/components/song-editor/SongTextEditor'
import type { SongVersionSuggestion } from '~/features/songs/types'
import { SimilarInLibraryPanel } from './SimilarInLibraryPanel'
import type { CandidateDraft } from '../types'
import { slidesToLines } from '../utils/lyricsDiff'

interface CandidateEditorPanelProps {
  tempId: string
  draft: CandidateDraft
  similar: SongVersionSuggestion[]
  onDraftChange: (tempId: string, draft: CandidateDraft) => void
}

/**
 * Edits a not-yet-imported candidate using the SAME building blocks as the
 * real song editor (`SongDetailsSection` + `SongTextEditor`), driven purely
 * by the staging item's in-memory draft. Nothing touches the DB until the user
 * imports the approved set. The "similar in library" panel sits on top so the
 * operator sees potential duplicates while editing.
 */
export function CandidateEditorPanel({
  tempId,
  draft,
  similar,
  onDraftChange,
}: CandidateEditorPanelProps) {
  const { t } = useTranslation('songDiscovery')

  const patch = (changes: Partial<CandidateDraft>) => {
    onDraftChange(tempId, { ...draft, ...changes })
  }

  // The candidate's current (edited) lyric lines, for the similar-songs diff.
  const candidateLines = useMemo(
    () => slidesToLines(draft.slides),
    [draft.slides],
  )

  return (
    <div className="space-y-4">
      <SimilarInLibraryPanel
        similar={similar}
        candidateLines={candidateLines}
      />

      <SongDetailsSection
        title={draft.title}
        categoryId={draft.categoryId}
        tagIds={[]}
        metadata={draft.metadata}
        isNew
        idPrefix={`discovery-${tempId}-`}
        onTitleChange={(title) => patch({ title })}
        onCategoryChange={(categoryId) => patch({ categoryId })}
        onTagsChange={() => {
          /* tags aren't part of the batch-import payload yet */
        }}
        onMetadataChange={(field: keyof SongMetadata, value) =>
          patch({ metadata: { ...draft.metadata, [field]: value } })
        }
      />

      <div className="h-[60vh]">
        <SongTextEditor
          // Each candidate's text is its own.
          key={tempId}
          songId={null}
          slides={draft.slides}
          onSlidesChange={(slides) => patch({ slides })}
        />
      </div>

      <p className="text-xs text-fg-hint">{t('editorHint')}</p>
    </div>
  )
}
