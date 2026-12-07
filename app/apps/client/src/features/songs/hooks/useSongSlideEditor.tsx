import { useCallback, useState } from 'react'

import { SongSlideEditModal } from '../components/slide-edit/SongSlideEditModal'

interface EditedSlide {
  songId: number
  slideId: number
}

/**
 * The slide editor dialog of a slide list: `openEditor` opens it on one slide
 * of a song, and `element`, rendered once by the list, is the dialog.
 */
export function useSongSlideEditor() {
  const [edited, setEdited] = useState<EditedSlide | null>(null)

  const openEditor = useCallback(
    (songId: number, slideId: number) => setEdited({ songId, slideId }),
    [],
  )

  const element = edited ? (
    <SongSlideEditModal
      key={`${edited.songId}:${edited.slideId}`}
      songId={edited.songId}
      slideId={edited.slideId}
      onClose={() => setEdited(null)}
    />
  ) : null

  return { openEditor, element }
}
