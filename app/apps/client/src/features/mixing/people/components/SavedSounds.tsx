import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { NativeSelect } from '~/ui/select'
import { SavedSoundTile } from './SavedSoundTile'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { Band, PerformerDetail } from '../types'
import { songOptions } from '../utils/songOptions'

interface SavedSoundsProps {
  performer: PerformerDetail
  /** The bands they are in, with their songs. */
  bands: Band[]
}

/** A performer's saved sounds as tiles, newest first, and saving their channel as it sounds now. */
export function SavedSounds({ performer, bands }: SavedSoundsProps) {
  const { t } = useTranslation('mixing')
  const { canSetup, isConnected } = useMixingConsole()
  const [song, setSong] = useState('')
  const save = useMixingToolAction<{
    performerId: string
    bandId?: string
    songId?: string
  }>('performers', 'performer_save_settings')
  const options = songOptions(bands)
  const nameOf = (ref: string | null) =>
    ref ? (options.find((o) => o.value === ref)?.label ?? ref) : undefined
  const blocked = !canSetup
    ? t('people.sounds.needsSetup')
    : !isConnected
      ? t('people.sounds.needsConsole')
      : null
  const capture = () => {
    const [bandId, songId] = song ? song.split('/') : []
    save.mutate({
      performerId: performer.id,
      ...(bandId && songId && { bandId, songId }),
    })
  }

  return (
    <section className="flex flex-col gap-3" data-testid="mixing-people-sounds">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium text-fg">
          {t('people.sounds.title')}
        </h3>
        <p className="text-xs text-fg-hint">{t('people.sounds.description')}</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {options.length > 0 && (
          <div className="min-w-0 flex-1 basis-48">
            <label htmlFor="people-sound-song" className="sr-only">
              {t('people.sounds.song')}
            </label>
            <NativeSelect
              id="people-sound-song"
              value={song}
              disabled={blocked !== null}
              options={[
                { value: '', label: t('people.sounds.anySong') },
                ...options,
              ]}
              onChange={setSong}
            />
          </div>
        )}
        <Button
          variant="secondary"
          className="h-11 md:h-9"
          disabled={blocked !== null || save.isPending}
          onClick={capture}
          data-testid="mixing-people-save-sound"
        >
          {t('people.sounds.save')}
        </Button>
      </div>
      {(blocked || save.error) && (
        <p
          className="text-xs text-fg-label"
          role={save.error ? 'alert' : undefined}
        >
          {save.error?.message ?? blocked}
        </p>
      )}
      {performer.lastSettings.length === 0 ? (
        <p className="text-xs text-fg-hint">{t('people.sounds.empty')}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {performer.lastSettings.map((sound) => (
            <SavedSoundTile
              key={sound.id}
              sound={sound}
              songName={nameOf(sound.song)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
