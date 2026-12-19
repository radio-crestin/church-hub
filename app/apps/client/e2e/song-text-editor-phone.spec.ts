import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Editing a song on a phone (T-321): the editor opens on the text, where the
 * bold, italic and underline the screens show are drawn in place and put on
 * or taken off a word with a tap on it and one on B / I / U. The Chords button
 * shows the chords over the words; a tap on a word opens the chord picker, a
 * modal with its search focused, to pick, change or remove its chord, or to
 * add any chord typed. A typo fixed in the text keeps every chord and style on its word,
 * and the text read back from the slides is the text that was saved.
 */

test.use({ hasTouch: true, isMobile: true })

const PHONES = [
  { name: 'iPhone', width: 390, height: 844 },
  { name: 'Android', width: 360, height: 780 },
]

interface StoredSong {
  slides: Array<{
    content: string
    label: string | null
    chords: Array<{ wordIndex: number; chord: string }> | null
    styleOverrides: {
      ranges?: Array<{ start: number; end: number; bold?: boolean }>
    } | null
  }>
}

async function storedSong(request: APIRequestContext, songId: number) {
  const { data } = await (await request.get(`/api/songs/${songId}`)).json()
  return data as StoredSong
}

async function createSong(request: APIRequestContext) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Phone text editor ${Date.now()}`,
      slides: [
        {
          content:
            '<p>O Doamne mare când privesc</p><p>La tot ce mâna Ta a făcut</p>',
          sortOrder: 0,
          label: 'V1',
          chords: [
            { wordIndex: 0, chord: 'G' },
            { wordIndex: 4, chord: 'C' },
          ],
          // "Doamne mare" in bold.
          styleOverrides: { ranges: [{ start: 2, end: 13, bold: true }] },
        },
        {
          content: '<p>Atunci cântă al meu suflet</p>',
          sortOrder: 1,
          label: 'C1',
        },
      ],
    },
  })
  expect(response.status()).toBe(201)
  return ((await response.json()).data as { id: number }).id
}

/** Puts the caret inside a word of the text, the way a tap on it does. */
async function tapIntoWord(input: Locator, word: string) {
  await input.tap()
  await input.evaluate((el: HTMLTextAreaElement, w) => {
    const at = el.value.indexOf(w) + 1
    el.setSelectionRange(at, at)
  }, word)
}

/** The chords view's button for a word, whatever chord sits over it. */
const chordWord = (page: Page, word: string) =>
  page
    .getByTestId('slide-chord-word')
    .filter({ has: page.getByText(word, { exact: true }) })

/** As much as a phone's on-screen keyboard covers. */
const KEYBOARD_PX = 300

/**
 * Shows or hides the on-screen keyboard as a phone's browser does: only the
 * visual viewport shrinks (followKeyboard reads it), which a desktop browser
 * can't do by itself.
 */
async function setKeyboard(page: Page, px: number) {
  await page.evaluate((covered) => {
    const viewport = window.visualViewport!
    Object.defineProperty(viewport, 'height', {
      configurable: true,
      get: () => window.innerHeight - covered,
    })
    viewport.dispatchEvent(new Event('resize'))
  }, px)
}

/**
 * The picker sits in the middle of the space the screen has left: between
 * the top and the keyboard (`covered` px of it), wholly inside it.
 */
async function expectCenteredAboveKeyboard(
  page: Page,
  picker: Locator,
  covered: number,
) {
  const keyboardTop = page.viewportSize()!.height - covered
  await expect(async () => {
    const box = (await picker.boundingBox())!
    const above = box.y
    const below = keyboardTop - (box.y + box.height)
    expect(above).toBeGreaterThanOrEqual(0)
    expect(below).toBeGreaterThanOrEqual(0)
    expect(Math.abs(above - below)).toBeLessThanOrEqual(4)
  }).toPass()
}

const marked = (page: Page, mark: string) =>
  page.getByTestId('song-text-editor').locator(`[data-mark~="${mark}"]`)

for (const phone of PHONES) {
  test(`on an ${phone.name} (${phone.width} wide) a song is edited as text, with its highlights and chords`, {
    tag: '@smoke',
  }, async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize({ width: phone.width, height: phone.height })
    const songId = await createSong(request)
    const input = page.getByTestId('song-text-input')

    try {
      await test.step('Edit opens the text, with the slide labels beside it and the bold drawn in it', async () => {
        await page.goto(`/songs/${songId}`)
        await page.getByTestId('song-edit').tap()
        await expect(page).toHaveURL(new RegExp(`/songs/${songId}\\?edit=text`))
        await expect(input).toHaveValue(
          'O Doamne mare când privesc\nLa tot ce mâna Ta a făcut\n\nAtunci cântă al meu suflet',
        )
        await expect(page.getByTestId('song-text-slide-label')).toHaveText([
          'V1',
          'C1',
        ])
        await expect(marked(page, 'bold')).toHaveText(['Doamne mare'])
      })

      await test.step('a typo is fixed by typing', async () => {
        await tapIntoWord(input, 'privesc')
        await input.evaluate((el: HTMLTextAreaElement) => {
          const at = el.value.indexOf('când')
          el.setSelectionRange(at, at)
        })
        await page.keyboard.type('Tu, ')
        await expect(input).toHaveValue(/O Doamne mare Tu, când privesc/)
        await expect(marked(page, 'bold')).toHaveText(['Doamne mare'])
      })

      await test.step('with the keyboard up, the tab bar steps aside and B I U sit right above the keyboard', async () => {
        const tabBar = page.getByTestId('mobile-tab-bar')
        await expect(tabBar).toBeVisible()
        await setKeyboard(page, KEYBOARD_PX)
        await expect(tabBar).toBeHidden()
        const keyboardTop = page.viewportSize()!.height - KEYBOARD_PX
        await expect(async () => {
          const toolbar = (await page
            .getByTestId('song-text-toolbar')
            .boundingBox())!
          expect(toolbar.y + toolbar.height).toBeLessThanOrEqual(
            keyboardTop + 1,
          )
          expect(toolbar.y + toolbar.height).toBeGreaterThan(keyboardTop - 8)
        }).toPass({ timeout: 5_000 })
        await setKeyboard(page, 0)
        await expect(tabBar).toBeVisible()
      })

      await test.step('a tap on a word and on B makes it bold; again takes it off', async () => {
        const bold = page.getByTestId('song-text-bold')
        await tapIntoWord(input, 'suflet')
        await expect(bold).toHaveAttribute('aria-pressed', 'false')
        await bold.tap()
        await expect(marked(page, 'bold')).toHaveText(['Doamne mare', 'suflet'])
        await expect(bold).toHaveAttribute('aria-pressed', 'true')
        // The text kept its caret: the keyboard stays up.
        await expect(input).toBeFocused()
        await bold.tap()
        await expect(marked(page, 'bold')).toHaveText(['Doamne mare'])
        await page.getByTestId('song-text-underline').tap()
        await expect(marked(page, 'underline')).toHaveText(['suflet'])
        // On one word of a bold phrase, B takes the whole phrase off.
        await tapIntoWord(input, 'Doamne')
        await expect(bold).toHaveAttribute('aria-pressed', 'true')
        await bold.tap()
        await expect(marked(page, 'bold')).toHaveCount(0)
        // A selection is made bold as it is.
        await input.evaluate((el: HTMLTextAreaElement) => {
          const at = el.value.indexOf('Doamne mare')
          el.setSelectionRange(at, at + 'Doamne mare'.length)
        })
        await bold.tap()
        await expect(marked(page, 'bold')).toHaveText(['Doamne mare'])
      })

      await test.step('Chords shows them over the words; a tap on a word opens the picker, ready to search', async () => {
        await page.getByTestId('song-text-chords-toggle').tap()
        await expect(page.getByTestId('song-chords-view')).toBeVisible()
        // The typo fix moved no chord: G on "O", C on "privesc".
        await expect(page.getByTestId('slide-chord')).toHaveText(['G', 'C'])
        await chordWord(page, 'cântă').tap()
        const picker = page.getByRole('dialog', { name: 'Chord for “cântă”' })
        await expect(picker).toBeVisible()
        await expect(picker.getByTestId('slide-chord-filter')).toBeFocused()
        // With the keyboard up, it sits centered in the space above it.
        await setKeyboard(page, KEYBOARD_PX)
        await expectCenteredAboveKeyboard(page, picker, KEYBOARD_PX)
        await page.keyboard.type('am')
        await expect(
          picker.getByTestId('slide-chord-option').first(),
        ).toHaveText('Am')
        await setKeyboard(page, 0)
        await picker
          .getByTestId('slide-chord-option')
          .filter({ hasText: /^Am$/ })
          .tap()
        await expect(picker).toHaveCount(0)
        await expect(page.getByTestId('slide-chord')).toHaveText([
          'G',
          'C',
          'Am',
        ])
      })

      await test.step('a tap on a chord changes it, or removes it', async () => {
        await chordWord(page, 'cântă').tap()
        const picker = page.getByTestId('slide-chord-picker')
        // The song's own chords come first.
        await expect(
          picker.getByTestId('slide-chord-option').first(),
        ).toHaveText('G')
        await picker
          .getByTestId('slide-chord-option')
          .filter({ hasText: /^D$/ })
          .tap()
        await expect(page.getByTestId('slide-chord')).toHaveText([
          'G',
          'C',
          'D',
        ])
        // Closed without a pick, the chord stays; then a word on another slide.
        await chordWord(page, 'cântă').tap()
        await picker.getByRole('button', { name: 'Close' }).tap()
        await expect(picker).toHaveCount(0)
        await chordWord(page, 'privesc').tap()
        await expect(
          page.getByRole('dialog', { name: 'Chord for “privesc”' }),
        ).toBeVisible()
        await page.getByTestId('slide-chord-remove').tap()
        await expect(page.getByTestId('slide-chord')).toHaveText(['G', 'D'])
      })

      await test.step('any chord typed can be added, even one the lists only start with', async () => {
        await chordWord(page, 'privesc').tap()
        const picker = page.getByTestId('slide-chord-picker')
        await page.keyboard.type('asus')
        await expect(
          picker.getByTestId('slide-chord-option').first(),
        ).toHaveText('Asus2')
        await expect(picker.getByTestId('slide-chord-create')).toHaveText(
          'Add “Asus”',
        )
        await page.keyboard.press('Enter')
        await expect(picker).toHaveCount(0)
        await chordWord(page, 'Atunci').tap()
        await page.keyboard.type('c/e')
        await picker.getByTestId('slide-chord-create').tap()
        await expect(page.getByTestId('slide-chord')).toHaveText([
          'G',
          'Asus',
          'C/E',
          'D',
        ])
      })

      let text = ''
      await test.step('back to the text, it reads as before, and as slides and back too', async () => {
        await page.getByTestId('song-text-chords-toggle').tap()
        await expect(input).toHaveValue(
          'O Doamne mare Tu, când privesc\nLa tot ce mâna Ta a făcut\n\nAtunci cântă al meu suflet',
        )
        text = await input.inputValue()
        await page.getByTestId('song-editor-mode-slides').tap()
        await expect(page.getByTestId('stage-thumbnail')).toHaveCount(2)
        await page.getByTestId('song-editor-mode-text').tap()
        await expect(input).toHaveValue(text)
        await expect(marked(page, 'underline')).toHaveText(['suflet'])
      })

      await test.step('Save keeps the text, the highlights and the chords', async () => {
        await page.getByTestId('song-editor-save').tap()
        await expect(page.getByTestId('song-editor')).toHaveCount(0, {
          timeout: 10000,
        })
        const song = await storedSong(request, songId)
        expect(song.slides.map((s) => s.label)).toEqual(['V1', 'C1'])
        expect(song.slides[0].chords).toEqual([
          { wordIndex: 0, chord: 'G' },
          { wordIndex: 5, chord: 'Asus' },
        ])
        // Kept in the order they were put on, so read by word.
        const byWord = [...(song.slides[1].chords ?? [])].sort(
          (a, b) => a.wordIndex - b.wordIndex,
        )
        expect(byWord).toEqual([
          { wordIndex: 0, chord: 'C/E' },
          { wordIndex: 1, chord: 'D' },
        ])
        expect(song.slides[0].styleOverrides?.ranges).toEqual([
          { start: 2, end: 13, bold: true },
        ])
      })

      await test.step('reopened, the editor shows the saved song, in the mode last used', async () => {
        await page.getByTestId('song-edit').tap()
        await expect(page).toHaveURL(/edit=text/)
        await expect(input).toHaveValue(text)
        await expect(marked(page, 'bold')).toHaveText(['Doamne mare'])
        await expect(marked(page, 'underline')).toHaveText(['suflet'])
      })
    } finally {
      await request.delete(`/api/songs/${songId}`)
    }
  })
}

test('in Romanian, a chord typed in solfège is added, its bass in solfège too', async ({
  page,
  request,
}) => {
  await setAppLanguage(page, 'ro')
  await page.setViewportSize({ width: 390, height: 844 })
  const songId = await createSong(request)
  try {
    await page.goto(`/songs/${songId}?edit=text`)
    const toggle = page.getByTestId('song-text-chords-toggle')
    if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
      await toggle.tap()
    }
    await chordWord(page, 'Atunci').tap()
    await page.keyboard.type('sol/si')
    const create = page.getByTestId('slide-chord-create')
    await expect(create).toHaveText('Adaugă „Sol/Si”')
    await create.tap()
    await expect(page.getByTestId('slide-chord')).toHaveText([
      'Sol',
      'Do',
      'Sol/Si',
    ])
    await page.getByTestId('song-editor-save').tap()
    await expect(page.getByTestId('song-editor')).toHaveCount(0, {
      timeout: 10000,
    })
    const song = await storedSong(request, songId)
    expect(song.slides[1].chords).toEqual([{ wordIndex: 0, chord: 'G/B' }])
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
})

test('slides are labelled by themselves, and a label can be chosen or typed instead', async ({
  page,
  request,
}) => {
  await setAppLanguage(page, 'en')
  await page.setViewportSize({ width: 390, height: 844 })
  const chorus = '<p>Cântă suflete</p><p>Cântă-I slavă</p>'
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Auto labels ${Date.now()}`,
      slides: [
        '<p>Prima strofă</p>',
        chorus,
        '<p>A doua strofă</p>',
        chorus,
      ].map((content, sortOrder) => ({ content, sortOrder })),
    },
  })
  const songId = ((await response.json()).data as { id: number }).id
  const input = page.getByTestId('song-text-input')
  const labels = page.getByTestId('song-text-slide-label')
  try {
    await page.goto(`/songs/${songId}?edit=text`)
    // The words sung twice are the chorus.
    await expect(labels).toHaveText(['V1', 'C1', 'V2', 'C1'])

    // A new slide is the next verse.
    await input.tap()
    await input.press('ControlOrMeta+End')
    await page.keyboard.type('\n\nA treia strofă')
    await expect(labels).toHaveText(['V1', 'C1', 'V2', 'C1', 'V3'])

    // Chosen by hand, a label stays; the others number around it.
    await labels.nth(2).tap()
    const picker = page.getByRole('dialog', { name: 'Label for slide 3' })
    await expect(picker.getByTestId('slide-label-auto')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Centered on the screen, or in the space above the keyboard when it is up.
    await setKeyboard(page, 0)
    await expectCenteredAboveKeyboard(page, picker, 0)
    await setKeyboard(page, KEYBOARD_PX)
    await expectCenteredAboveKeyboard(page, picker, KEYBOARD_PX)
    await setKeyboard(page, 0)
    await picker.getByTestId('slide-label-option').getByText('Bridge').tap()
    await expect(picker).toHaveCount(0)
    await expect(labels).toHaveText(['V1', 'C1', 'Bridge', 'C1', 'V2'])

    // Typed by hand on the first; then the third back to automatic.
    await labels.nth(0).tap()
    await page.getByTestId('slide-label-input').fill('Start')
    await page.getByTestId('slide-label-use').tap()
    await labels.nth(2).tap()
    await page.getByTestId('slide-label-auto').tap()
    await expect(labels).toHaveText(['Start', 'C1', 'V1', 'C1', 'V2'])

    // The chords view shows them beside the slides too.
    await page.getByTestId('song-text-chords-toggle').tap()
    await expect(labels).toHaveText(['Start', 'C1', 'V1', 'C1', 'V2'])
    await page.getByTestId('song-text-chords-toggle').tap()

    await page.getByTestId('song-editor-save').tap()
    await expect(page.getByTestId('song-editor')).toHaveCount(0, {
      timeout: 10000,
    })
    const song = await storedSong(request, songId)
    expect(song.slides.map((s) => s.label)).toEqual([
      'Start',
      'C1',
      'V1',
      'C1',
      'V2',
    ])
  } finally {
    await request.delete(`/api/songs/${songId}`)
  }
})
