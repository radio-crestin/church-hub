import { usePhotoDecoded } from './hooks/usePhotoDecoded'
import type { ScreenBackgroundConfig } from '../../types'
import { ScreenBackground } from '../rendering/ScreenBackground'

interface EditorBackgroundProps {
  background: ScreenBackgroundConfig | undefined
}

/**
 * The edited slide's background. A photo starts as the small still the strip
 * already has, so choosing a slide answers at once, and is drawn at full size
 * as soon as it is decoded.
 */
export function EditorBackground({ background }: EditorBackgroundProps) {
  const isDecoded = usePhotoDecoded(background)
  return <ScreenBackground background={background} thumbnail={!isDecoded} />
}
