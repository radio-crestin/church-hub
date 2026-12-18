import type { TFunction } from 'i18next'

import type { SceneSetup } from '../types'

const ORDER: SceneSetup[] = ['routing', 'phantom', 'console']

/** The setup kinds named in a sentence: "routing, +48V phantom power and console settings". */
export function setupKinds(
  kinds: Iterable<SceneSetup>,
  t: TFunction<'mixing'>,
  language: string,
): string {
  const chosen = new Set(kinds)
  return new Intl.ListFormat(language, { type: 'conjunction' }).format(
    ORDER.filter((kind) => chosen.has(kind)).map((kind) =>
      t(`scenes.setupKinds.${kind}`),
    ),
  )
}
