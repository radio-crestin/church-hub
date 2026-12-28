import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { answerOf } from './helpers/heavy-work/answer-of'
import type { PresentationState } from '../../server/src/service/presentation/types'

/**
 * Church Hub stopping in the middle of a service (a crash, the power, an
 * update) comes back with empty screens, and nothing takes them by itself:
 * not the slide that was there, nor a program set to start with the app. The
 * operator goes on from where they choose. On any other start that program
 * runs.
 */
test.describe
  .serial('A stop in the middle of a service', () => {
    test.setTimeout(300_000)

    const server = new ExtraServer()
    let api: APIRequestContext
    let songId: number
    let programId: number

    const post = async <T>(path: string, data: object = {}) =>
      answerOf<T>(await api.post(path, { data }))

    const onScreens = async () =>
      (
        await answerOf<PresentationState>(
          await api.get('/api/presentation/state'),
        )
      ).temporaryContent
    const showSong = () =>
      post('/api/presentation/temporary-song', { songId, slideIndex: 1 })

    /** The server is back, and has decided about the program. */
    async function expectNothingStarts() {
      await expect.poll(() => server.log).toContain(`${programId} not started`)
      expect(await onScreens()).toBeNull()
      expect(
        await answerOf(await api.get('/api/schedules/automation')),
      ).toEqual({ running: false })
    }

    async function expectProgramStarts() {
      await expect
        .poll(async () => (await onScreens())?.data)
        .toMatchObject({ scheduleId: programId, scheduleItemIndex: 0 })
      await post('/api/schedules/automation/stop')
    }

    async function crash() {
      await server.crash()
      await server.start()
    }

    test.beforeAll(async () => {
      await server.start()
      api = await server.adminRequest()
      const slides = ['First', 'Second'].map((text, sortOrder) => ({
        content: `<p>${text}</p>`,
        sortOrder,
      }))
      const song = { title: 'E2E Crash Song', slides }
      songId = (await post<{ id: number }>('/api/songs', song)).id
      const program = { title: 'E2E Crash Program' }
      programId = (await post<{ id: number }>('/api/schedules', program)).id
      for (const item of [
        { slideType: 'announcement', slideContent: '<p>Welcome</p>' },
        { songId },
      ])
        await post(`/api/schedules/${programId}/items`, item)
      await post('/api/schedules', {
        id: programId,
        ...program,
        automation: { startOnAppStart: true },
      })
    })

    test.afterAll(async () => {
      await api?.dispose()
      await server.dispose()
    })

    test('nothing goes on the screens by itself: after a crash, another right after it, an update', async () => {
      for (const show of [
        showSong,
        // A step of the very program that starts with the app.
        () => post(`/api/schedules/${programId}/steps/1/present`),
      ]) {
        await show()
        expect(await onScreens()).not.toBeNull()
        await crash()
        await expectNothingStarts()
      }
      await crash()
      await expectNothingStarts()

      await showSong()
      await server.stop('SIDECAR RESTART')
      await server.start()
      await expectNothingStarts()
    })

    test('any other start is a new one: closed by the operator, or hours later', async () => {
      await showSong()
      await server.stop()
      await server.start()
      await expectProgramStarts()

      await showSong()
      await server.crash()
      const db = new DatabaseSync(server.databasePath)
      db.exec(
        'UPDATE presentation_state SET updated_at = updated_at - 14400000',
      )
      db.close()
      await server.start()
      await expectProgramStarts()
    })
  })
