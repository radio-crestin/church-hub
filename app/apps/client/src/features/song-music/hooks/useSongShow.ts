import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { songMusicKeys } from '../service/songMusicKeys'
import {
  getSongShow,
  showPlayerSong,
  stopPlayerSong,
} from '../service/songShow'

/**
 * The player's song on the screens. Fetched once; the server's `song_show`
 * WebSocket message keeps it current.
 */
export function useSongShow() {
  const { t } = useTranslation('music')
  const { showToast } = useToast()
  const queryClient = useQueryClient()

  const { data: state } = useQuery({
    queryKey: songMusicKeys.show,
    queryFn: getSongShow,
    staleTime: Number.POSITIVE_INFINITY,
  })

  const options = {
    onSuccess: (next: Awaited<ReturnType<typeof getSongShow>>) => {
      queryClient.setQueryData(songMusicKeys.show, next)
    },
    onError: () => showToast(t('songs.showFailed'), 'error'),
  }
  const show = useMutation({ mutationFn: showPlayerSong, ...options })
  const stop = useMutation({ mutationFn: stopPlayerSong, ...options })

  return { state, show, stop }
}
