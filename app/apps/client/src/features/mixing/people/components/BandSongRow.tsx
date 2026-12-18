import { Pencil, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import type { BandSong } from '../types'

interface BandSongRowProps {
  song: BandSong
  canEdit: boolean
  /** Left out for a library song: its title, key and tempo live in the library. */
  onEdit?: () => void
  onRemove: () => void
}

/** One song of a band: its title, where it comes from, its key (gold) and tempo. */
export function BandSongRow({
  song,
  canEdit,
  onEdit,
  onRemove,
}: BandSongRowProps) {
  const { t } = useTranslation('mixing')
  return (
    <li
      data-testid={`mixing-band-song-${song.id}`}
      className="grid min-h-11 grid-cols-[1fr_auto] items-center gap-x-3 border-b border-line py-1.5 last:border-b-0 md:grid-cols-[1fr_7rem_5rem_5rem_4rem]"
    >
      <span className="min-w-0 truncate text-sm text-fg">{song.name}</span>
      <span className="col-start-1 row-start-2 truncate text-xs text-fg-hint md:col-start-auto md:row-start-auto">
        {song.songId === null
          ? t('people.songs.soundOnly')
          : t('people.songs.fromLibrary')}
        <span className="md:hidden">
          {song.key && (
            <>
              {' · '}
              <span className="font-medium text-key">{song.key}</span>
            </>
          )}
          {song.tempoBpm !== null &&
            ` · ${t('people.songs.bpm', { n: song.tempoBpm })}`}
        </span>
      </span>
      <span className="hidden truncate text-sm font-medium text-key md:block">
        {song.key ?? ''}
      </span>
      <span className="hidden text-sm tabular-nums text-fg-label md:block">
        {song.tempoBpm === null
          ? ''
          : t('people.songs.bpm', { n: song.tempoBpm })}
      </span>
      <span className="col-start-2 row-span-2 row-start-1 flex justify-end md:col-start-auto md:row-span-1 md:row-start-auto">
        {onEdit && (
          <HeaderIconButton
            label={t('people.songs.edit', { name: song.name })}
            disabled={!canEdit}
            onClick={onEdit}
            data-testid={`mixing-band-song-${song.id}-edit`}
          >
            <Pencil aria-hidden strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
        )}
        <HeaderIconButton
          label={t('people.songs.remove', { name: song.name })}
          disabled={!canEdit}
          onClick={onRemove}
          data-testid={`mixing-band-song-${song.id}-remove`}
        >
          <X aria-hidden strokeWidth={1.5} className="h-4 w-4" />
        </HeaderIconButton>
      </span>
    </li>
  )
}
