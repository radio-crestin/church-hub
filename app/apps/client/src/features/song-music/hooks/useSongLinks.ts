import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { linkSongs, unlinkSong } from '../service/songMusic'
import { songMusicKeys } from '../service/songMusicKeys'

/** Links music files to songs and unlinks them, wherever they are shown. */
export function useSongLinks() {
  const { t } = useTranslation('music')
  const { showToast } = useToast()
  const queryClient = useQueryClient()

  const options = {
    onError: () => showToast(t('songs.linkFailed'), 'error'),
    onSettled: () =>
      Promise.all(
        [['music', 'files'], ['music', 'playlist'], songMusicKeys.links].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  }

  const link = useMutation({ mutationFn: linkSongs, ...options })
  const unlink = useMutation({
    mutationFn: ({ fileId, songId }: { fileId: number; songId: number }) =>
      unlinkSong(fileId, songId),
    ...options,
  })
  return { link, unlink }
}
