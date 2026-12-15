import { useTranslation } from 'react-i18next'

import { useOBSScenes } from '~/features/livestream/hooks'
import { useFollowStatus } from './useFollowStatus'
import { useMixLayers } from './useMixLayers'
import { useSongTitles } from './useSongTitles'
import { DEFAULT_LAYER } from '../constants'
import type { LayerRef } from '../types'

export interface SceneChoice {
  layer: LayerRef
  label: string
  group: 'default' | 'scenes' | 'songs'
  /** This scene is on air now, or this song is on screen. */
  isOnAir: boolean
  /** How many settings its mix sets. */
  count: number
}

/**
 * What the Mixer can edit: the default mix, every Church Hub scene (and a
 * deleted one whose mix is kept), and the songs that have their own mix,
 * the one being edited included before anything is saved for it.
 */
export function useSceneChoices(selected: LayerRef): SceneChoice[] {
  const { t } = useTranslation('mixing')
  const { scenes } = useOBSScenes()
  const { data: layers = [] } = useMixLayers()
  const { data: follow } = useFollowStatus()
  const countOf = (layer: LayerRef) =>
    layers.find((one) => one.scope === layer.scope && one.key === layer.key)
      ?.values.length ?? 0

  const sceneNames = new Set(scenes.map((scene) => scene.obsSceneName))
  const keptScenes = layers
    .filter((layer) => layer.scope === 'scene' && !sceneNames.has(layer.key))
    .map((layer) => layer.key)
  const songIds = [
    ...new Set([
      ...layers.filter((layer) => layer.scope === 'song').map((l) => l.key),
      ...(selected.scope === 'song' ? [selected.key] : []),
    ]),
  ].map(Number)
  const titles = useSongTitles(songIds)

  return [
    {
      layer: DEFAULT_LAYER,
      label: t('mixes.default'),
      group: 'default',
      isOnAir: false,
      count: countOf(DEFAULT_LAYER),
    },
    ...scenes.map((scene) => {
      const layer: LayerRef = { scope: 'scene', key: scene.obsSceneName }
      return {
        layer,
        label: scene.displayName || scene.obsSceneName,
        group: 'scenes' as const,
        isOnAir: follow?.moment.obsScene === scene.obsSceneName,
        count: countOf(layer),
      }
    }),
    ...keptScenes.map((key) => {
      const layer: LayerRef = { scope: 'scene', key }
      return {
        layer,
        label: t('scenes.deletedScene', { name: key }),
        group: 'scenes' as const,
        isOnAir: false,
        count: countOf(layer),
      }
    }),
    ...songIds.map((id) => {
      const layer: LayerRef = { scope: 'song', key: String(id) }
      return {
        layer,
        label: titles.get(id) ?? t('scenes.deletedSong', { id }),
        group: 'songs' as const,
        isOnAir: follow?.moment.songId === id,
        count: countOf(layer),
      }
    }),
  ]
}
