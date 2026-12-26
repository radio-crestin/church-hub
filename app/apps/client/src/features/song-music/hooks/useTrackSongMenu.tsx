import { useNavigate } from '@tanstack/react-router'
import { FileMusic, Link2, Timer, Unlink } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { MusicFile } from '~/features/music/types'
import { SongPickerModal } from '~/features/songs/components/SongPickerModal'
import type { ActionMenuItem } from '~/ui/menu'
import { useHasPermission } from '~/ui/PermissionGate'
import { useSongLinks } from './useSongLinks'
import { MusicTimingDialog } from '../components/MusicTimingDialog'

/**
 * What a track's ⋮ menu does with its song (choose, change, open, remove,
 * its verse times), and the dialogs it opens.
 */
export function useTrackSongMenu(): {
  songMenuItems: (track: MusicFile) => ActionMenuItem[]
  songDialogs: ReactNode
} {
  const { t } = useTranslation('music')
  const navigate = useNavigate()
  const canViewSongs = useHasPermission('songs.view')
  const { link, unlink } = useSongLinks()
  const [choosingFor, setChoosingFor] = useState<MusicFile | null>(null)
  const [timing, setTiming] = useState<MusicFile | null>(null)

  const songMenuItems = (track: MusicFile): ActionMenuItem[] => {
    const { song } = track
    const choose: ActionMenuItem = {
      id: 'choose-song',
      label: t(song ? 'songs.change' : 'songs.choose'),
      icon: <Link2 className="h-4 w-4" strokeWidth={1.5} />,
      onSelect: () => setChoosingFor(track),
      testId: 'music-choose-song',
    }
    if (!song) return canViewSongs ? [choose] : []
    return [
      {
        id: 'verse-times',
        label: t('songs.times'),
        icon: <Timer className="h-4 w-4" strokeWidth={1.5} />,
        onSelect: () => setTiming(track),
        testId: 'music-verse-times',
      },
      ...(canViewSongs
        ? [
            {
              id: 'open-song',
              label: t('songs.open'),
              icon: <FileMusic className="h-4 w-4" strokeWidth={1.5} />,
              onSelect: () =>
                void navigate({
                  to: '/songs/$songId',
                  params: { songId: String(song.id) },
                }),
              testId: 'music-open-song',
            },
            choose,
          ]
        : []),
      {
        id: 'unlink-song',
        label: t('songs.unlink'),
        icon: <Unlink className="h-4 w-4" strokeWidth={1.5} />,
        onSelect: () => unlink.mutate({ fileId: track.id, songId: song.id }),
        testId: 'music-unlink-song',
      },
    ]
  }

  const songDialogs = (
    <>
      <SongPickerModal
        isOpen={choosingFor !== null}
        onClose={() => setChoosingFor(null)}
        onSongSelect={(songId) => {
          if (choosingFor) link.mutate([{ fileId: choosingFor.id, songId }])
        }}
      />
      {timing?.song && (
        <MusicTimingDialog
          fileId={timing.id}
          canRepeat={timing.format === 'midi'}
          songTitle={timing.song.title}
          onClose={() => setTiming(null)}
        />
      )}
    </>
  )

  return { songMenuItems, songDialogs }
}
