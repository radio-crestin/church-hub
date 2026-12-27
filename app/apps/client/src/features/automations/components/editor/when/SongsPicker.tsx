import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SongPickerModal } from '~/features/songs/components'
import { getSongById } from '~/features/songs/service'
import { Button, HeaderIconButton } from '~/ui/button'
import type { NamedId } from '../../../draft/types'

interface SongsPickerProps {
  songs: NamedId[]
  onChange: (songs: NamedId[]) => void
}

/** The songs that set an automation off, each with a way to take it out. */
export function SongsPicker({ songs, onChange }: SongsPickerProps) {
  const { t } = useTranslation('automations')
  const [picking, setPicking] = useState(false)

  const add = async (id: number) => {
    if (songs.some((song) => song.id === id)) return
    const song = await getSongById(id)
    onChange([...songs, { id, title: song?.title ?? null }])
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {songs.length > 0 && (
        <ul className="w-full">
          {songs.map(({ id, title }) => {
            const name = title ?? t('say.deletedSong')
            return (
              <li
                key={id}
                className="flex min-h-11 items-center gap-2 border-b border-line text-sm text-fg"
              >
                <span className="min-w-0 flex-1 break-words">{name}</span>
                <HeaderIconButton
                  label={t('editor.when.removeSong', { title: name })}
                  onClick={() => onChange(songs.filter((s) => s.id !== id))}
                >
                  <X aria-hidden strokeWidth={1.5} className="h-4 w-4" />
                </HeaderIconButton>
              </li>
            )
          })}
        </ul>
      )}
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setPicking(true)}
        data-testid="automation-add-song"
      >
        <Plus aria-hidden strokeWidth={1.5} className="h-4 w-4" />
        {t('editor.when.addSong')}
      </Button>
      <SongPickerModal
        isOpen={picking}
        onClose={() => setPicking(false)}
        onSongSelect={add}
      />
    </div>
  )
}
