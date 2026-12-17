import type { TFunction } from 'i18next'

import type { MixScene } from '../types'

/** A snapshot's or backup's name; one without is named by how and when it was made: "Captured · 10:32, 17 Dec". */
export function sceneName(
  scene: MixScene,
  t: TFunction,
  language: string,
): string {
  if (scene.name) return scene.name
  const when = new Intl.DateTimeFormat(language, {
    hour: '2-digit',
    minute: '2-digit',
    day: 'numeric',
    month: 'short',
  }).format(scene.createdAt)
  return t(`mixing:scenes.origin.${scene.origin}`, { when })
}
