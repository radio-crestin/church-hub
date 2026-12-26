import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * Performers, bands and their songs, and the stage (CH-291), through the
 * tools' REST twins: a band song links a Church Hub song (its key and
 * tempo come from the library) or is sound-only; the stage keeps who stands
 * at which mic; only mixing.setup changes any of it.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

async function tool<T = any>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.ok(), `${name}: ${await res.text()}`).toBe(true)
  return (await res.json()).data as T
}

async function failing(
  request: APIRequestContext,
  name: string,
  data: object,
): Promise<{ status: number; error: string }> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  return { status: res.status(), error: (await res.json()).error }
}

const unique = () => `${Date.now()}-${Math.round(Math.random() * 1e6)}`

// Each test makes what it needs and takes it away: none waits on another.
test.describe('Mixing: performers, bands, songs and the stage', () => {
  // Left connected, its channel names would move the next spec's import.
  test.afterAll(({ request }) => resetPracticeMixer(request))

  test('a band plays a library song and a sound-only one; the library gives the key and tempo', async ({
    request,
  }) => {
    const title = `Band song ${unique()}`
    const created = await request.post('/api/songs', {
      data: {
        title,
        keyLine: 'Sol M',
        tempo: '72 bpm',
        slides: [{ content: `${title} verse`, sortOrder: 0, label: 'V1' }],
      },
    })
    expect(created.ok()).toBe(true)
    const songId = (await created.json()).data.id as number

    const band = await tool(request, 'band_set', {
      name: `Worship team ${unique()}`,
      target: { vocalPlace: 'on top, dry and upfront' },
    })
    const linked = await tool(request, 'song_set', {
      bandId: band.id,
      songId,
      target: {
        leadVsBacking: 'backing as loud as the lead in the last chorus',
      },
    })
    expect(linked).toMatchObject({
      id: `song-${songId}`,
      songId,
      name: title,
      key: 'Sol M',
      tempoBpm: 72,
    })
    const refused = await failing(request, 'song_set', {
      bandId: band.id,
      songId,
      key: 'La m',
    })
    expect(refused.status).toBe(400)
    expect(refused.error).toContain('song library')

    const soundOnly = await tool(request, 'song_set', {
      bandId: band.id,
      name: 'Intro jam',
      key: 'Re M',
      tempoBpm: 96,
    })
    expect(soundOnly).toMatchObject({
      id: 'intro-jam',
      songId: null,
      key: 'Re M',
      tempoBpm: 96,
    })

    await tool(request, 'sound_note_add', {
      kind: 'wanted',
      text: 'More air on the intro',
      bandId: band.id,
      bandSongId: 'intro-jam',
    })
    const full = await tool(request, 'band_get', { bandId: band.id })
    expect(full.songs.map((s: { id: string }) => s.id)).toEqual([
      `song-${songId}`,
      'intro-jam',
    ])
    expect(full.target.vocalPlace).toBe('on top, dry and upfront')
    expect(full.soundNotes.map((n: { text: string }) => n.text)).toContain(
      'More air on the intro',
    )

    await tool(request, 'song_remove', {
      bandId: band.id,
      songId: 'intro-jam',
      confirm: true,
    })
    const notes = await tool<{ text: string }[]>(request, 'sound_notes_get', {
      bandId: band.id,
    })
    expect(notes.map((n) => n.text)).not.toContain('More air on the intro')
    await tool(request, 'band_remove', { bandId: band.id, confirm: true })
    expect(
      (await failing(request, 'band_get', { bandId: band.id })).status,
    ).toBe(400)
    await request.delete(`/api/songs/${songId}`)
  })

  /** A library song with a key and tempo; its id. */
  async function librarySong(request: APIRequestContext, title: string) {
    const created = await request.post('/api/songs', {
      data: {
        title,
        keyLine: 'Sol M',
        tempo: '72 bpm',
        slides: [{ content: `${title} verse`, sortOrder: 0, label: 'V1' }],
      },
    })
    expect(created.ok()).toBe(true)
    return (await created.json()).data.id as number
  }

  for (const how of ['one', 'bulk'] as const) {
    test(`deleting a library song (${how}) leaves its band song sound-only, with its title, key, tempo and notes`, async ({
      request,
    }) => {
      const title = `Deleted song ${unique()}`
      const songId = await librarySong(request, title)
      const band = await tool(request, 'band_set', { name: `Band ${unique()}` })
      try {
        await tool(request, 'song_set', {
          bandId: band.id,
          songId,
          target: { vocalPlace: 'dry' },
        })
        await tool(request, 'sound_note_add', {
          kind: 'heard',
          text: 'The bridge gets muddy',
          bandId: band.id,
          songId,
        })
        const deleted =
          how === 'one'
            ? await request.delete(`/api/songs/${songId}`)
            : await request.delete('/api/songs/bulk', {
                data: { ids: [songId] },
              })
        expect(deleted.ok()).toBe(true)

        const after = await tool(request, 'band_get', { bandId: band.id })
        expect(after.songs).toEqual([
          expect.objectContaining({
            id: `song-${songId}`,
            songId: null,
            name: title,
            key: 'Sol M',
            tempoBpm: 72,
            target: { vocalPlace: 'dry' },
          }),
        ])
        expect(after.soundNotes.map((n: { text: string }) => n.text)).toContain(
          'The bridge gets muddy',
        )
        // Still a band song like any other: it takes a new key.
        const changed = await tool(request, 'song_set', {
          bandId: band.id,
          id: `song-${songId}`,
          key: 'La M',
        })
        expect(changed).toMatchObject({ songId: null, key: 'La M' })
      } finally {
        await tool(request, 'band_remove', { bandId: band.id, confirm: true })
      }
    })
  }

  test('a removed band song comes back whole: its id, target and notes', async ({
    request,
  }) => {
    const band = await tool(request, 'band_set', { name: `Band ${unique()}` })
    try {
      await tool(request, 'song_set', {
        bandId: band.id,
        name: 'Outro jam',
        key: 'Mi m',
        tempoBpm: 110,
        target: { vocalPlace: 'wide' },
      })
      await tool(request, 'sound_note_add', {
        kind: 'wanted',
        text: 'Less snare in the outro',
        bandId: band.id,
        bandSongId: 'outro-jam',
      })
      const before = await tool(request, 'band_get', { bandId: band.id })
      await tool(request, 'song_remove', {
        bandId: band.id,
        songId: 'outro-jam',
        confirm: true,
      })
      expect(
        (await tool(request, 'band_get', { bandId: band.id })).soundNotes,
      ).toEqual([])

      const back = await tool(request, 'song_restore', {
        bandId: band.id,
        id: 'outro-jam',
      })
      expect(back).toEqual(before.songs[0])
      const after = await tool(request, 'band_get', { bandId: band.id })
      expect(after.soundNotes).toEqual(before.soundNotes)
      // Once back, there is nothing left to bring back.
      const again = await failing(request, 'song_restore', {
        bandId: band.id,
        id: 'outro-jam',
      })
      expect(again.status).toBe(404)
    } finally {
      await tool(request, 'band_remove', { bandId: band.id, confirm: true })
    }
  })

  test('a library song a band has already is refused with a clear message', async ({
    request,
  }) => {
    const title = `Twice ${unique()}`
    const songId = await librarySong(request, title)
    const band = await tool(request, 'band_set', { name: `Band ${unique()}` })
    try {
      await tool(request, 'song_set', { bandId: band.id, songId })
      await tool(request, 'song_set', { bandId: band.id, name: 'Jam' })
      const twice = await failing(request, 'song_set', {
        bandId: band.id,
        id: 'jam',
        songId,
      })
      expect(twice.status).toBe(400)
      expect(twice.error).toContain('already')
    } finally {
      await tool(request, 'band_remove', { bandId: band.id, confirm: true })
      await request.delete(`/api/songs/${songId}`)
    }
  })

  test('the stage keeps who sings into which mic, and a singer change for one song', async ({
    request,
  }) => {
    const tag = unique()
    const ana = await tool(request, 'performer_set', {
      name: `Ana ${tag}`,
      voice: { type: 'alto', problems: ['harsh-2-4k'] },
      monitor: { kind: 'wedge', bus: 1 },
    })
    const elena = await tool(request, 'performer_set', {
      name: `Elena ${tag}`,
      role: 'backing-vocal',
    })
    const band = await tool(request, 'band_set', { name: `Band ${tag}` })
    await tool(request, 'performer_set', { id: ana.id, bandIds: [band.id] })
    const song = await tool(request, 'song_set', {
      bandId: band.id,
      name: `Song ${tag}`,
    })

    const source = await tool(request, 'room_set_source', {
      name: `Vocal ${tag}`,
      kind: 'vocalist',
    })
    const mic = await tool(request, 'room_set_mic', {
      name: `Mic ${tag}`,
      profileId: 'shure-sm58',
      input: { channel: 13 },
      sourceId: source.id,
    })
    expect(mic).toMatchObject({ micType: 'dynamic', pattern: 'cardioid' })

    await tool(request, 'room_link_performer', {
      performerId: ana.id,
      micIds: [mic.id],
      sourceIds: [source.id],
    })
    // A mic has one usual singer: giving it to Elena takes it from Ana.
    await tool(request, 'room_link_performer', {
      performerId: elena.id,
      micIds: [mic.id],
    })
    let stage = await tool(request, 'stage_get')
    const linkOf = (id: string) =>
      stage.performers.find(
        (l: { performerId: string }) => l.performerId === id,
      )
    expect(linkOf(elena.id).micIds).toEqual([mic.id])
    expect(linkOf(ana.id).micIds).toEqual([])

    await tool(request, 'room_set_singer', {
      micId: mic.id,
      performerId: ana.id,
      bandId: band.id,
      songId: song.id,
    })
    stage = await tool(request, 'stage_get')
    expect(stage.singerChanges).toContainEqual({
      micId: mic.id,
      performerId: ana.id,
      song: `${band.id}/${song.id}`,
    })

    // The vocal blend reads the stage: Ana sings this song on channel 13.
    const blend = await tool(request, 'vocal_blend_context', {
      bandId: band.id,
      bandSongId: song.id,
    })
    const singerIds = blend.singers.map(
      (s: { performer: { id: string } }) => s.performer.id,
    )
    const anaSings = blend.singers[singerIds.indexOf(ana.id)]
    expect(anaSings.mics.map((m: { channel: number }) => m.channel)).toEqual([
      13,
    ])
    expect(anaSings.start.hpf.hz).toBeGreaterThan(0)
    expect(singerIds).not.toContain(elena.id)

    const found = await tool(request, 'room_find_input', { channel: 13 })
    expect(found.channels[0].mics.map((m: { id: string }) => m.id)).toContain(
      mic.id,
    )
    expect(found.channels[0].start.kind).toBe('vocalist')

    const got = await tool(request, 'performer_get', { performerId: ana.id })
    expect(got.voice).toEqual({ type: 'alto', problems: ['harsh-2-4k'] })
    expect(got.bands.map((b: { id: string }) => b.id)).toEqual([band.id])

    const removed = await tool(request, 'performer_remove', {
      performerId: ana.id,
      confirm: true,
    })
    expect(removed.rooms).toEqual(['main'])
    stage = await tool(request, 'stage_get')
    expect(linkOf(ana.id)).toBeUndefined()
    expect(
      stage.singerChanges.some(
        (c: { performerId: string }) => c.performerId === ana.id,
      ),
    ).toBe(false)

    await tool(request, 'room_remove_mic', { micId: mic.id })
    const left = await tool(request, 'room_remove_source', {
      sourceId: source.id,
    })
    expect(left.removed).toBe(source.id)
    // Elena stays on the stage without her mic until she is removed too: a
    // singer left there would change the next spec's console-setup plan.
    await tool(request, 'performer_remove', {
      performerId: elena.id,
      confirm: true,
    })
    stage = await tool(request, 'stage_get')
    expect(linkOf(elena.id)).toBeUndefined()
    await tool(request, 'band_remove', { bandId: band.id, confirm: true })
  })

  test("a performer's channel is saved from the practice mixer", async ({
    request,
  }) => {
    const connect = await connectFreshPracticeMixer(request)
    expect(connect.ok()).toBe(true)
    const singer = await tool(request, 'performer_set', {
      name: `Saved ${unique()}`,
    })
    const saved = await tool(request, 'performer_save_settings', {
      performerId: singer.id,
      channel: 13,
      why: 'her voice in the loud songs',
    })
    expect(saved.channel).toBe(13)
    expect(saved.summary[0]).toContain('fader')
    expect(
      saved.summary.some((line: string) => line.startsWith('Low cut')),
    ).toBe(true)
    const got = await tool(request, 'performer_get', {
      performerId: singer.id,
    })
    expect(got.lastSettings).toHaveLength(1)
    expect(got.lastSettings[0].lines).toBeUndefined()
    await tool(request, 'performer_remove', {
      performerId: singer.id,
      confirm: true,
    })
  })

  test('view rights read the book and the stage but change nothing', async () => {
    const viewer = await playwrightRequest.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
    })
    try {
      expect(
        (
          await viewer.post('/api/mixing/tools/performer_list', { data: {} })
        ).status(),
      ).toBe(200)
      expect(
        (
          await viewer.post('/api/mixing/tools/stage_get', { data: {} })
        ).status(),
      ).toBe(200)
      for (const [name, data] of [
        ['performer_set', { name: 'Nope' }],
        ['band_set', { name: 'Nope' }],
        ['room_set_mic', { name: 'Nope' }],
        ['room_set_source', { name: 'Nope' }],
      ] as const) {
        const res = await viewer.post(`/api/mixing/tools/${name}`, { data })
        expect(res.status(), name).toBe(403)
      }
    } finally {
      await viewer.dispose()
    }
  })
})
