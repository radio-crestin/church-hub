import { Music } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SongPickerModal } from '~/features/songs/components'
import { Select, type SelectOption } from '~/ui/select'
import { type SceneChoice, useSceneChoices } from '../../hooks/useSceneChoices'
import type { LayerRef } from '../../types'
import { layerFromParam, layerToParam } from '../../utils/layerParam'

interface SceneSelectorProps {
  value: LayerRef
  onChange: (layer: LayerRef) => void
}

/** The last row of the songs, which opens the song picker; never a layer's param (those are `default` or `scope:key`). */
const CHOOSE_SONG = 'choose-song'

/** The scene on air carries the projector's red ring, said as "on air"; never a Live label. */
function OnAirRing() {
  const { t } = useTranslation('mixing')
  return (
    <span
      role="img"
      aria-label={t('scenes.onAir')}
      className="h-2.5 w-2.5 rounded-full ring-2 ring-live"
    />
  )
}

function useSceneOptions(value: LayerRef): SelectOption[] {
  const { t } = useTranslation('mixing')
  const choices = useSceneChoices(value)
  const groupName = (group: SceneChoice['group']) =>
    group === 'default' ? undefined : t(`scenes.groups.${group}`)
  return [
    ...choices.map((choice) => ({
      value: layerToParam(choice.layer),
      label: choice.label,
      group: groupName(choice.group),
      icon: choice.isOnAir ? <OnAirRing /> : undefined,
      description:
        choice.count > 0
          ? t('scenes.settingsCount', { count: choice.count })
          : undefined,
    })),
    {
      value: CHOOSE_SONG,
      label: t('scenes.chooseSong'),
      group: groupName('songs'),
      icon: <Music strokeWidth={1.75} />,
    },
  ]
}

/**
 * What the Mixer edits: the default mix, a scene or a song, in groups, the
 * scene on air marked; "Choose a song…" opens the song picker for a song
 * that has no mix yet.
 */
export function SceneSelector({ value, onChange }: SceneSelectorProps) {
  const { t } = useTranslation('mixing')
  const options = useSceneOptions(value)
  const [isPickingSong, setIsPickingSong] = useState(false)

  const choose = (param: string) => {
    if (param === CHOOSE_SONG) return setIsPickingSong(true)
    const layer = layerFromParam(param)
    if (layer) onChange(layer)
  }

  return (
    <div className="min-w-0 flex-1 sm:max-w-md">
      <Select
        size="lg"
        aria-label={t('scenes.selectorLabel')}
        testId="mixing-scene-selector"
        value={layerToParam(value)}
        options={options}
        onChange={choose}
      />
      <SongPickerModal
        isOpen={isPickingSong}
        onClose={() => setIsPickingSong(false)}
        onSongSelect={(songId) => {
          setIsPickingSong(false)
          onChange({ scope: 'song', key: String(songId) })
        }}
      />
    </div>
  )
}
