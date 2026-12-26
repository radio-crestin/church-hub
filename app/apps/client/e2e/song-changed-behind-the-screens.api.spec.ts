import { expect, test } from '@playwright/test'

import { runOnServerCode } from './helpers/heavy-work/run-on-server-code'

/**
 * T-400: the song on the screens is a copy kept in memory. When the library
 * under it changes other than by a save here (a restore, a sync), the copy
 * follows it, and is never taken for another song or an older one.
 */

test.describe.configure({ mode: 'parallel' })

/** A song on the screens, at its last slide, and what the screens hear. */
const PRESENTED = `
  const { upsertSong } = await load('service/songs/index.ts')
  const { presentTemporarySong, getPresentationState } = await load('service/presentation/index.ts')
  const { onPresentationStateBroadcast } = await load('websocket/index.ts')
  const { isApplyingLiveState } = await load('service/live-sync/applyLiveState.ts')
  const { refreshPresentedSong } = await load('service/presented-song/refreshPresentedSong.ts')
  const slides = (...words) => words.map((word, sortOrder) => ({ content: '<p>' + word + '</p>', sortOrder }))
  const shown = () => {
    const { temporaryContent, updatedAt } = getPresentationState()
    const { slides, currentSlideIndex } = temporaryContent.data
    return { words: slides.map((slide) => slide.content), at: currentSlideIndex, chords: slides[currentSlideIndex].chords, updatedAt }
  }
  const song = upsertSong({ title: 'Cantare', slides: slides('Unu', 'Doi') })
  presentTemporarySong({ songId: song.id, slideIndex: 1 })
  const heard = []
  onPresentationStateBroadcast(() => heard.push(isApplyingLiveState() ? 'here' : 'church'))`

interface Shown {
  words: string[]
  at: number
  chords: unknown
  updatedAt: number
}

test('a restore changes the words on the screens, never the song', async () => {
  const { other, same } = (await runOnServerCode(`${PRESENTED}
    const { importDatabase } = await load('service/database/index.ts')
    const { Database } = await import('bun:sqlite')
    /** Restores a copy of the library with this change in it. */
    const restore = async (name, change) => {
      const { getRawDatabase } = await load('db/index.ts')
      const path = process.env.CHURCH_HUB_DATA_DIR + '/' + name + '.db'
      getRawDatabase().run("VACUUM INTO '" + path + "'")
      const copy = new Database(path)
      change(copy)
      copy.close()
      const { success, error } = await importDatabase(path)
      if (!success) throw new Error(error)
      return shown()
    }
    const firstSlide = "(SELECT id FROM song_slides WHERE song_id = " + song.id + " ORDER BY sort_order LIMIT 1)"
    // The id belongs to another song there.
    const other = await restore('other', (copy) => {
      copy.run("UPDATE songs SET uuid = 'another-song' WHERE id = " + song.id)
      copy.run("UPDATE song_slides SET content = '<p>Alta</p>' WHERE id = " + firstSlide)
    })
    const same = await restore('same', (copy) => {
      copy.run("UPDATE songs SET uuid = '" + song.uuid + "' WHERE id = " + song.id)
      copy.run("UPDATE song_slides SET content = '<p>Unu, corectat</p>' WHERE id = " + firstSlide)
    })
    answer({ other, same })`)) as { other: Shown; same: Shown }
  expect(other).toMatchObject({ words: ['<p>Unu</p>', '<p>Doi</p>'], at: 1 })
  expect(same).toMatchObject({
    words: ['<p>Unu, corectat</p>', '<p>Doi</p>'],
    at: 1,
  })
})

test('a device that follows another’s slides takes a synced song for its own screens only', async () => {
  const { followed, older, newer, heard } = (await runOnServerCode(`${PRESENTED}
    const { setShownLive } = await load('service/live-sync/liveShown.ts')
    const { toLiveState } = await load('service/live-sync/toLiveState.ts')
    const { applyLiveState } = await load('service/live-sync/applyLiveState.ts')
    // As the presenter sends it: with the chords of a version of theirs.
    const live = toLiveState(getPresentationState())
    live.temporaryContent.data.chordVersionId = -1
    const chords = [{ chord: 'Am', position: 0 }]
    live.temporaryContent.data.slides[1].chords = chords
    live.temporaryContent.data.slides[0].content = '<p>Unu, abia corectat</p>'
    live.temporaryContent.data.songUpdatedAt += 10
    setShownLive({ id: 'shown-by-another-device' })
    applyLiveState(live)
    const followed = shown()
    heard.length = 0
    // An older sync comes in before the presenter's correction does.
    refreshPresentedSong([song.id])
    const older = shown()
    db.run("INSERT INTO song_slides (song_id, content, sort_order) VALUES (?, '<p>Zero</p>', -1)", [song.id])
    // Adding the slide saved the song just now: the sync's time is later.
    db.run('UPDATE songs SET updated_at = updated_at + 20 WHERE id = ?', [song.id])
    refreshPresentedSong([song.id])
    answer({ followed, older, newer: shown(), heard })`)) as Record<
    'followed' | 'older' | 'newer',
    Shown
  > & { heard: string[] }
  expect(older).toEqual(followed)
  expect(newer).toMatchObject({
    words: ['<p>Zero</p>', '<p>Unu</p>', '<p>Doi</p>'],
    at: 2,
    chords: [{ chord: 'Am' }],
    // Never newer than what the presenter shows next.
    updatedAt: followed.updatedAt + 1,
  })
  expect(heard).toEqual(['here'])
})

test('a verse more in a program’s song moves the next step with it', async () => {
  const { before, after, elsewhere } = (await runOnServerCode(`${PRESENTED}
    const { upsertSchedule, addItemToSchedule } = await load('service/schedules/index.ts')
    const { presentStepAt } = await load('service/schedule-automation/presentStepAt.ts')
    const program = upsertSchedule({ title: 'Program' })
    const next = upsertSong({ title: 'Urmatoarea', slides: slides('Trei') })
    for (const { id } of [song, next]) addItemToSchedule({ scheduleId: program.id, songId: id })
    await presentStepAt(program.id, 1)
    const step = () => {
      const { scheduleItemIndex, currentSlideIndex, nextItemPreview } = getPresentationState().temporaryContent.data
      return { scheduleItemIndex, currentSlideIndex, next: nextItemPreview.preview }
    }
    const before = step()
    upsertSong({ id: song.id, title: 'Cantare', slides: slides('Zero', 'Unu', 'Doi') })
    refreshPresentedSong([song.id])
    const after = step()
    upsertSong({ id: next.id, title: 'Urmatoarea', slides: slides('Trei, corectat') })
    refreshPresentedSong([next.id])
    answer({ before, after, elsewhere: step() })`)) as Record<string, unknown>
  expect(before).toEqual({
    scheduleItemIndex: 1,
    currentSlideIndex: 1,
    next: 'Trei',
  })
  expect(after).toEqual({
    scheduleItemIndex: 2,
    currentSlideIndex: 2,
    next: 'Trei',
  })
  expect(elsewhere).toMatchObject({ next: 'Trei, corectat' })
})
