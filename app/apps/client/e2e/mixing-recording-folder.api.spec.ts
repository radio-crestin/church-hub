import { mkdirSync, realpathSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  AI_MIXING_IN_HOME,
  makeAiMixingRecording,
  tone,
} from './helpers/ai-mixing-recordings'
import { ExtraServer } from './helpers/extra-server'
import { OpenedFolders } from './helpers/opened-folders'

/**
 * Show folder on a recording opens the folder where its sound really is, on
 * the computer running Church Hub: Church Hub's own folder for one copied
 * there, the files' own folder for an import that left them in place, with
 * spaces, a comma and Romanian letters in the path. A folder that is gone is
 * said, never opened as something else. On Windows the real Explorer is
 * asked which windows it shows.
 */

interface Listed {
  id: string
  name: string
  status: string
  tracks: { file: string }[]
}

async function tool<T>(
  api: APIRequestContext,
  name: string,
  data = {},
): Promise<T> {
  const res = await api.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data
}

/** The recording called `name`, once it is whole. */
async function whole(api: APIRequestContext, name: string): Promise<Listed> {
  let found: Listed | undefined
  await expect
    .poll(
      async () => {
        const { recordings } = await tool<{ recordings: Listed[] }>(
          api,
          'recording_list',
        )
        found = recordings.find((r) => r.name === name)
        return found?.status
      },
      { timeout: 30_000 },
    )
    .toBe('done')
  return found as Listed
}

test("Mixing: Show folder opens the folder with a recording's sound, or says it is gone", async () => {
  const server = new ExtraServer()
  const own = join(server.dataDir, 'Biserica Țepeș, sala mare')
  const home = join(server.dataDir, 'home')
  mkdirSync(own, { recursive: true })
  const opened = new OpenedFolders(server.dataDir)
  const vocal = { index: 1, name: 'Voce', channel: 1, data: tone(440, 1) }
  const made = { createdAt: '2026-10-18T07:30:00.000Z', tracks: [vocal] }
  makeAiMixingRecording(join(home, AI_MIXING_IN_HOME), {
    id: 'copied',
    name: 'Copied here',
    ...made,
  })
  const left = join(
    makeAiMixingRecording(join(home, 'Documents'), {
      id: 'Slujbă de dimineață, ora 10',
      name: 'left',
      ...made,
    }),
    'tracks',
  )
  try {
    await server.start({
      ...opened.prepare(),
      CHURCH_HUB_USER_HOME: home,
      DATABASE_PATH: join(own, 'app.db'),
    })
    const api = await server.adminRequest()
    await tool(api, 'recording_import_ai_mixing', { ids: 'all' })
    const copied = await whole(api, 'Copied here')
    await tool(api, 'recording_import', { path: left, name: 'Left in place' })
    const inPlace = await whole(api, 'Left in place')
    expect(dirname(inPlace.tracks[0]?.file as string)).toBe(left)

    for (const [recording, inside] of [
      [copied, own],
      [inPlace, left],
    ] as const) {
      const { folder, file } = await tool<{ folder: string; file: string }>(
        api,
        'recording_reveal',
        { recordingId: recording.id },
      )
      expect(folder.startsWith(inside), folder).toBe(true)
      expect(dirname(file)).toBe(folder)
      const real = realpathSync.native(folder)
      await expect
        .poll(() => opened.list().map((path) => realpathSync.native(path)), {
          timeout: 30_000,
        })
        .toContain(real)
      opened.close(real)
    }

    // The app on this computer opens it itself: it is only told where.
    const before = opened.list()
    await tool(api, 'recording_reveal', { recordingId: copied.id, open: false })

    rmSync(left, { recursive: true, maxRetries: 20, retryDelay: 250 })
    const gone = await api.post('/api/mixing/tools/recording_reveal', {
      data: { recordingId: inPlace.id },
    })
    expect(gone.status()).toBe(409)
    expect((await gone.json()).data.text).toEqual({
      key: 'recordingFolder.missing',
      params: { folder: left },
    })
    expect(opened.list()).toEqual(before)
    await api.dispose()
  } finally {
    opened.close(realpathSync.native(server.dataDir))
    await server.dispose()
  }
})
