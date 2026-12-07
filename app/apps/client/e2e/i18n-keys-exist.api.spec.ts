import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

import { missingTranslationKeys } from './helpers/missing-translation-keys'

/**
 * Every static `t('…')` key the client uses exists in both the English and
 * the Romanian locale files. A missing one shows the raw key on screen: the
 * PowerPoint filmstrip read "actions.addSlide" under its slides, the song
 * import's duplicate dialog showed six raw keys.
 */
test('every translation key the client uses exists in English and Romanian', () => {
  const clientSrc = fileURLToPath(new URL('../src', import.meta.url))
  expect(missingTranslationKeys(clientSrc)).toEqual([])
})
