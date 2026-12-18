import { createFileRoute, redirect } from '@tanstack/react-router'

import { preferredSongEditorMode } from '~/features/songs/utils/preferredSongEditorMode'

/**
 * The song's old edit page. The editor now opens on the song page itself
 * (`?edit=…`), so links and bookmarks to this address land there.
 */
export const Route = createFileRoute('/songs/$songId/edit')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/songs/$songId',
      params,
      search: { edit: preferredSongEditorMode() },
      replace: true,
    })
  },
})
