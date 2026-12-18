import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SongPickerModal } from '~/features/songs/components/SongPickerModal'
import { Button } from '~/ui/button'
import { BandSongRow } from './BandSongRow'
import { SoundOnlySongForm } from './SoundOnlySongForm'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import { MixingNotice } from '../../components/MixingNotice'
import { useRemoveBandSong } from '../hooks/useRemoveBandSong'
import type { Band } from '../types'
import { restoreErrorKey } from '../utils/restoreErrorKey'

interface BandSongsProps {
  band: Band
  canEdit: boolean
}

/**
 * A band's songs: library songs (their key and tempo read from the library)
 * and sound-only ones edited here. Taking one off happens at once, with Undo.
 */
export function BandSongs({ band, canEdit }: BandSongsProps) {
  const { t } = useTranslation('mixing')
  const [picking, setPicking] = useState(false)
  /** The sound-only song being edited: 'new' adds one. */
  const [editing, setEditing] = useState<string | null>(null)
  const link = useMixingToolAction<{ bandId: string; songId: number }>(
    'performers',
    'song_set',
  )
  const removal = useRemoveBandSong()

  return (
    <section className="flex flex-col gap-2" data-testid="mixing-band-songs">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 flex-1 text-sm font-medium text-fg">
          {t('people.songs.title')}
          <span className="ml-1.5 text-xs font-normal tabular-nums text-fg-hint">
            {band.songs.length}
          </span>
        </h3>
        <Button
          variant="secondary"
          className="h-11 md:h-8"
          disabled={!canEdit}
          onClick={() => setPicking(true)}
          data-testid="mixing-band-add-library-song"
        >
          {t('people.songs.addLibrary')}
        </Button>
        <Button
          variant="secondary"
          className="h-11 md:h-8"
          disabled={!canEdit}
          onClick={() => setEditing('new')}
          data-testid="mixing-band-add-sound-song"
        >
          {t('people.songs.addSoundOnly')}
        </Button>
      </div>
      {removal.removed && (
        <MixingNotice
          testId="mixing-band-song-removed"
          action={
            <Button
              variant="ghost"
              size="sm"
              className="h-11 md:h-8"
              disabled={removal.undo.isPending}
              onClick={() =>
                removal.removed && removal.undo.mutate(removal.removed)
              }
              data-testid="mixing-band-song-undo"
            >
              {t('stage.undo')}
            </Button>
          }
        >
          {t('people.songs.removed', { name: removal.removed.name })}
        </MixingNotice>
      )}
      {editing === 'new' && (
        <SoundOnlySongForm
          bandId={band.id}
          song={null}
          onDone={() => setEditing(null)}
        />
      )}
      {(link.error || removal.remove.error) && (
        <p className="text-sm text-fg" role="alert">
          {(link.error ?? removal.remove.error)?.message}
        </p>
      )}
      {removal.undo.error && (
        <MixingNotice testId="mixing-band-song-undo-failed">
          {t(restoreErrorKey(removal.undo.error))}
        </MixingNotice>
      )}
      {band.songs.length === 0 ? (
        <p className="text-xs text-fg-hint">{t('people.songs.empty')}</p>
      ) : (
        <>
          <div className="hidden grid-cols-[1fr_7rem_5rem_5rem_4rem] gap-x-3 border-b border-line pb-1.5 text-xs text-fg-hint md:grid">
            <span>{t('people.songs.song')}</span>
            <span>{t('people.songs.from')}</span>
            <span>{t('people.songs.key')}</span>
            <span>{t('people.songs.tempo')}</span>
            <span />
          </div>
          <ul className="flex flex-col">
            {band.songs.map((song) =>
              editing === song.id ? (
                <li key={song.id} className="py-1.5">
                  <SoundOnlySongForm
                    bandId={band.id}
                    song={song}
                    onDone={() => setEditing(null)}
                  />
                </li>
              ) : (
                <BandSongRow
                  key={song.id}
                  song={song}
                  canEdit={canEdit && !removal.remove.isPending}
                  onEdit={
                    song.songId === null ? () => setEditing(song.id) : undefined
                  }
                  onRemove={() => removal.remove.mutate(song)}
                />
              ),
            )}
          </ul>
        </>
      )}
      <p className="text-xs text-fg-hint">{t('people.songs.hint')}</p>
      <SongPickerModal
        isOpen={picking}
        onClose={() => setPicking(false)}
        onSongSelect={(songId) => link.mutate({ bandId: band.id, songId })}
      />
    </section>
  )
}
