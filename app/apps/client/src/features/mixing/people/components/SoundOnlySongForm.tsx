import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import type { BandSong } from '../types'

interface SoundOnlySongFormProps {
  bandId: string
  /** The sound-only song to change; null adds one. */
  song: BandSong | null
  onDone: () => void
}

/** A song that is not in the library, with its own name, key and tempo, on one line. */
export function SoundOnlySongForm({
  bandId,
  song,
  onDone,
}: SoundOnlySongFormProps) {
  const { t } = useTranslation('mixing')
  const save = useMixingToolAction('performers', 'song_set')
  const [name, setName] = useState(song?.name ?? '')
  const [key, setKey] = useState(song?.key ?? '')
  const [tempo, setTempo] = useState(song?.tempoBpm?.toString() ?? '')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      {
        bandId,
        ...(song && { id: song.id }),
        name: name.trim(),
        key: key.trim() || null,
        tempoBpm: tempo ? Number(tempo) : null,
      },
      { onSuccess: onDone },
    )
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-2 rounded-lg bg-field p-2"
      data-testid="mixing-band-song-form"
    >
      <div className="flex flex-wrap gap-2">
        <Input
          aria-label={t('people.songs.name')}
          placeholder={t('people.songs.name')}
          value={name}
          autoFocus
          onChange={(e) => setName(e.target.value)}
          className="min-w-0 flex-1 basis-48 bg-panel max-md:h-11"
          data-testid="mixing-band-song-name"
        />
        <Input
          aria-label={t('people.songs.key')}
          placeholder={t('people.songs.keyPlaceholder')}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          className="w-24 bg-panel max-md:h-11"
          data-testid="mixing-band-song-key"
        />
        <Input
          aria-label={t('people.songs.tempo')}
          placeholder={t('people.songs.tempoPlaceholder')}
          type="number"
          inputMode="numeric"
          min={30}
          max={300}
          value={tempo}
          onChange={(e) => setTempo(e.target.value)}
          className="w-24 bg-panel tabular-nums max-md:h-11"
          data-testid="mixing-band-song-tempo"
        />
      </div>
      {save.error && (
        <p className="text-sm text-fg" role="alert">
          {save.error.message}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          className="h-11 md:h-8"
          onClick={onDone}
        >
          {t('stage.cancel')}
        </Button>
        <Button
          type="submit"
          className="h-11 md:h-8"
          disabled={!name.trim() || save.isPending}
          data-testid="mixing-band-song-save"
        >
          {t('stage.save')}
        </Button>
      </div>
    </form>
  )
}
