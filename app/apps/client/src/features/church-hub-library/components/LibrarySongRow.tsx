import type { LibraryManifestSong } from '@church-hub/song-formats'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { addLibrarySong } from '../service/addLibrarySong'
import type { ChurchHubLibrary } from '../service/readChurchHubLibrary'

interface LibrarySongRowProps {
  library: ChurchHubLibrary
  song: LibraryManifestSong
}

/** A library song: its title, and "Add" to put it in this library. */
export function LibrarySongRow({ library, song }: LibrarySongRowProps) {
  const { t } = useTranslation('songDiscovery')
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const add = useMutation({
    mutationFn: () => addLibrarySong(library, song.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['songs'] }),
    onError: (error) =>
      showToast(
        t('churchHubLibrary.addFailed', { error: String(error) }),
        'error',
      ),
  })
  const Icon = add.isSuccess ? Check : add.isPending ? Loader2 : Plus

  return (
    <li
      className="flex min-h-11 items-center gap-3 py-1.5 pr-1.5 pl-4"
      data-testid="library-song"
    >
      <span className="min-w-0 flex-1 truncate text-sm text-fg-body">
        {song.title}
      </span>
      <Button
        variant="outline"
        disabled={add.isPending || add.isSuccess}
        onClick={() => add.mutate()}
        aria-label={`${t(add.isSuccess ? 'churchHubLibrary.added' : 'churchHubLibrary.add')}: ${song.title}`}
      >
        <Icon
          strokeWidth={1.5}
          className={`h-4 w-4 ${add.isPending ? 'animate-spin' : ''}`}
        />
        {t(add.isSuccess ? 'churchHubLibrary.added' : 'churchHubLibrary.add')}
      </Button>
    </li>
  )
}
