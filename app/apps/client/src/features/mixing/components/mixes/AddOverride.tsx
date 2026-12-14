import { Music, Radio } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useOBSScenes } from '~/features/livestream/hooks'
import { SongPickerModal } from '~/features/songs/components'
import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { NativeSelect } from '~/ui/select'
import type { LayerRef } from '../../types'

interface AddOverrideProps {
  onAdd: (layer: LayerRef) => void
}

/** Starts an override for a song (the song picker) or an OBS scene. */
export function AddOverride({ onAdd }: AddOverrideProps) {
  const { t } = useTranslation('mixing')
  const [isPickingSong, setIsPickingSong] = useState(false)
  const [isPickingScene, setIsPickingScene] = useState(false)
  const { scenes } = useOBSScenes()
  const [scene, setScene] = useState('')
  const sceneNames = scenes.map((candidate) => candidate.obsSceneName)
  const chosenScene = (scene || sceneNames[0] || '').trim()

  const add = (layer: LayerRef) => {
    setIsPickingScene(false)
    onAdd(layer)
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <p className="px-2 text-xs text-fg-hint">{t('mixes.add.title')}</p>
      <div className="flex flex-wrap gap-2 px-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setIsPickingSong(true)}
          data-testid="mixing-add-song-override"
        >
          <Music strokeWidth={1.75} className="h-3.5 w-3.5" />
          {t('mixes.add.song')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={isPickingScene}
          onClick={() => setIsPickingScene(!isPickingScene)}
        >
          <Radio strokeWidth={1.75} className="h-3.5 w-3.5" />
          {t('mixes.add.scene')}
        </Button>
      </div>

      {isPickingScene && (
        <form
          className="flex gap-2 px-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (chosenScene) add({ scope: 'scene', key: chosenScene })
          }}
        >
          {sceneNames.length > 0 ? (
            <NativeSelect
              id="mixing-override-scene"
              value={chosenScene}
              onChange={setScene}
              options={sceneNames.map((name) => ({ value: name, label: name }))}
            />
          ) : (
            <Input
              aria-label={t('mixes.add.sceneName')}
              placeholder={t('mixes.add.sceneName')}
              value={scene}
              onChange={(event) => setScene(event.target.value)}
            />
          )}
          <Button type="submit" size="sm" className="h-9 shrink-0">
            {t('mixes.add.confirm')}
          </Button>
        </form>
      )}

      <SongPickerModal
        isOpen={isPickingSong}
        onClose={() => setIsPickingSong(false)}
        onSongSelect={(songId) => add({ scope: 'song', key: String(songId) })}
      />
    </div>
  )
}
