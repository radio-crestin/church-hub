import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { SONGS_SHOWN_QUERY_KEY } from './useSongsShown'
import { clearSongsShown } from '../service/songsShown'

export function useClearSongsShown() {
  const { t } = useTranslation('songs')
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  return useMutation({
    mutationFn: clearSongsShown,
    onError: () => showToast(t('shown.clearError'), 'error'),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: SONGS_SHOWN_QUERY_KEY }),
  })
}
