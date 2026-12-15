import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { escapeRegExp } from './helpers/escape-reg-exp'

/**
 * Live translation names every language in the app's language: in Romanian,
 * "Română → Engleză, Maghiară, Ucraineană", never the English name and never
 * a code like "UK", which reads as the United Kingdom.
 */

const SETTINGS = '/api/live-translation/settings'

const TARGETS = [
  { id: 'names-en', targetLanguage: 'en', voiceName: 'alloy' },
  { id: 'names-hu', targetLanguage: 'hu', voiceName: 'alloy' },
  { id: 'names-uk', targetLanguage: 'uk', voiceName: 'alloy' },
]

const NAMES = {
  ro: {
    source: 'Română',
    targets: ['Engleză', 'Maghiară', 'Ucraineană'],
    settings: 'Setări',
  },
  en: {
    source: 'Romanian',
    targets: ['English', 'Hungarian', 'Ukrainian'],
    settings: 'Settings',
  },
} as const

let before: Record<string, unknown>

test.beforeEach(async ({ request }) => {
  before = await (await request.get(SETTINGS)).json()
  const saved = await request.put(SETTINGS, {
    data: {
      ...before,
      sourceLanguage: 'ro',
      targets: TARGETS,
      primaryTargetId: 'names-en',
    },
  })
  expect(saved.ok()).toBe(true)
})

test.afterEach(async ({ request }) => {
  await request.put(SETTINGS, { data: before })
})

/** What the server sends while translating: listeners and a line each. */
async function showRunningTranslation(page: Page) {
  await page.evaluate((targets) => {
    const transcription = [
      { id: 'ro', text: 'Har și pace', type: 'source', timestamp: 1 },
      ...targets.map((target, index) => ({
        id: target.id,
        text: `Line ${index}`,
        type: 'translation',
        targetId: target.id,
        targetLanguage: target.targetLanguage,
        timestamp: 2 + index,
      })),
    ]
    window.dispatchEvent(
      new CustomEvent('live-translation-message', {
        detail: {
          type: 'translation_state',
          payload: {
            isActive: true,
            engine: 'openai',
            outputModality: 'audio_text',
            sourceLanguage: 'ro',
            inputAudioLevel: 0,
            outputAudioLevel: 0,
            transcription,
            targets: targets.map((target, index) => ({
              ...target,
              outputAudioLevel: 0,
              listenerCount: index + 1,
            })),
            primaryTargetId: targets[0]?.id,
            startedAt: Date.now(),
          },
        },
      }),
    )
  }, TARGETS)
}

for (const language of ['ro', 'en'] as const) {
  const names = NAMES[language]

  test(`the page names the languages in the app's language (${language})`, async ({
    page,
  }) => {
    await setAppLanguage(page, language)
    await page.goto('/live-translation/')

    const languages = page.getByTestId('live-translation-languages')
    await expect(languages).toContainText(names.source)
    for (const name of names.targets) {
      await expect(languages.getByText(name, { exact: true })).toBeVisible()
    }

    await showRunningTranslation(page)
    const listeners = page.getByTestId('live-translation-listeners')
    for (const name of names.targets) {
      await expect(listeners.getByText(name, { exact: true })).toBeVisible()
    }
    // Each in the language bar and over its transcript; a target's also
    // with its listeners.
    const shown = (text: string) =>
      page.getByText(text, { exact: true }).filter({ visible: true })
    await expect(shown(names.source)).toHaveCount(2)
    for (const name of names.targets) {
      await expect(shown(name)).toHaveCount(3)
    }
    await expect(page.getByText('UK', { exact: true })).toHaveCount(0)

    await page
      .getByRole('button', { name: names.settings, exact: true })
      .first()
      .click()
    const dialog = page.getByRole('dialog')
    const field = (name: string) =>
      dialog
        .getByRole('combobox')
        .filter({ hasText: new RegExp(`^${escapeRegExp(name)}$`) })
    await expect(field(names.source)).toBeVisible()
    for (const name of names.targets) {
      await expect(field(name)).toBeVisible()
    }
  })

  test(`the dashboard card names the languages in the app's language (${language})`, async ({
    page,
  }) => {
    await setAppLanguage(page, language)
    await page.goto('/dashboard')

    await expect(
      page.getByTestId('live-translation-card-languages').locator('span'),
    ).toHaveText([...names.targets])
  })
}
