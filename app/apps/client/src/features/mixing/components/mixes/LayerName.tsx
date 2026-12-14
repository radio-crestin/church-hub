import { useTranslation } from 'react-i18next'

import { useSong } from '~/features/songs/hooks/useSong'
import type { LayerRef } from '../../types'

/** A layer as the operator knows it: "Default mix", "Song: Amazing grace", "Scene: Predica". */
export function LayerName({ layer }: { layer: LayerRef }) {
  const { t } = useTranslation('mixing')
  const songId = layer.scope === 'song' ? Number(layer.key) : null
  const { data: song } = useSong(songId)

  switch (layer.scope) {
    case 'default':
      return <>{t('mixes.default')}</>
    case 'scene':
      return <>{t('mixes.sceneLabel', { name: layer.key })}</>
    case 'song':
      return (
        <>{t('mixes.songLabel', { title: song?.title ?? `#${layer.key}` })}</>
      )
  }
}
