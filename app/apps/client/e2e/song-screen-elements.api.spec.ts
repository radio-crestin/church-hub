import { expect, test } from '@playwright/test'

/**
 * A screen's song layouts: the song (with the gama, "songKey", and the
 * "Amin", "amen"), its first slide (gama + strofa) and its last slide
 * (strofa + Amin), each element with its position, size and style. They
 * default into every screen (merged on read) and round-trip through the
 * config API, each layout independently of the others.
 */

test('a screen’s song layouts have their elements by default and save on their own', async ({
  request,
}) => {
  const created = await request.post('/api/screens', {
    data: { name: `E2E SongElems ${Date.now()}`, type: 'primary' },
  })
  expect(created.ok()).toBeTruthy()
  const screenId = (await created.json()).data.id as number
  const configs = async () =>
    (await (await request.get(`/api/screens/${screenId}`)).json()).data
      .contentConfigs
  const save = async (kind: string, config: unknown) => {
    const put = await request.put(`/api/screens/${screenId}/config/${kind}`, {
      data: { config },
    })
    expect(put.status()).toBe(200)
  }

  try {
    const defaults = await configs()
    for (const [kind, keys, absent] of [
      ['song', ['songKey', 'amen'], null],
      ['song_first_slide', ['mainText', 'songKey'], 'amen'],
      ['song_last_slide', ['mainText', 'amen'], 'songKey'],
    ] as const) {
      for (const key of keys) {
        const element = defaults[kind][key]
        expect(element, `${kind}.${key}`).toHaveProperty('constraints')
        expect(element).toHaveProperty('size')
        expect(element.style).toHaveProperty('color')
        expect(element.style).toHaveProperty('fontFamily')
      }
      if (absent) expect(defaults[kind][absent], kind).toBeUndefined()
    }

    const { song, song_first_slide: first, song_last_slide: last } = defaults
    song.songKey.style.color = '#ff0000'
    song.songKey.style.bold = true
    song.amen.hidden = true
    await save('song', song)
    first.songKey.constraints.top.value = 7
    first.mainText.style.color = '#abcdef'
    await save('song_first_slide', first)
    last.amen.constraints.top.value = 90
    last.amen.text = 'Slăvit să fie El!'
    last.mainText.style.color = '#fedcba'
    await save('song_last_slide', last)

    const saved = await configs()
    expect(saved.song.songKey.style).toMatchObject({
      color: '#ff0000',
      bold: true,
    })
    expect(saved.song.amen.hidden).toBe(true)
    expect(saved.song_first_slide.songKey.constraints.top.value).toBe(7)
    expect(saved.song_first_slide.mainText.style.color).toBe('#abcdef')
    expect(saved.song_last_slide.amen.constraints.top.value).toBe(90)
    expect(saved.song_last_slide.amen.text).toBe('Slăvit să fie El!')
    expect(saved.song_last_slide.mainText.style.color).toBe('#fedcba')
    // Each layout on its own: the song's lyrics keep their colour.
    expect(saved.song.mainText.style.color).not.toMatch(/#abcdef|#fedcba/)
  } finally {
    await request.delete(`/api/screens/${screenId}`)
  }
})
