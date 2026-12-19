import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * An import's tracks are proposed on the channels of the room's stage
 * (CH-291, CH-294), as AI Mixing does: a stem named after a performer goes
 * on the channel of the mic they sing into or the instrument they play,
 * though no channel is named after them. On the practice mixer (its channel
 * 14 is "BV 1", 9 is "Gtr L").
 */

/** A 16-bit PCM mono WAV at 48 kHz, half a second of silence. */
function wav(file: string): void {
  const frames = 24_000
  const b = Buffer.alloc(44 + frames * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + frames * 2, 4)
  b.write('WAVE', 8)
  b.write('fmt ', 12)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(48_000, 24)
  b.writeUInt32LE(96_000, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(frames * 2, 40)
  writeFileSync(file, b)
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: Record<string, unknown> = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

interface Scanned {
  tracks: {
    name: string
    channel: number | null
    reason: { key: string; params?: Record<string, unknown> }
  }[]
}

test.describe("Mixing: an import matches the stage's performers", () => {
  let folder = ''
  const performers: string[] = []
  const mics: string[] = []
  const sources: string[] = []

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    folder = mkdtempSync(join(tmpdir(), 'church-hub-import-stage-'))
    wav(join(folder, 'Sunday - 01 Miriam Tulbure.wav'))
    wav(join(folder, 'Sunday - 02 Daniel Oprea.wav'))
  })

  test.afterAll(async ({ request }) => {
    for (const performerId of performers) {
      await request.post('/api/mixing/tools/room_unlink_performer', {
        data: { performerId },
      })
      await request.post('/api/mixing/tools/performer_remove', {
        data: { performerId, confirm: true },
      })
    }
    for (const micId of mics) {
      await request.post('/api/mixing/tools/room_remove_mic', {
        data: { micId },
      })
    }
    for (const sourceId of sources) {
      await request.post('/api/mixing/tools/room_remove_source', {
        data: { sourceId },
      })
    }
    rmSync(folder, { recursive: true, force: true })
    await resetPracticeMixer(request)
    await request.post('/api/mixing/disconnect')
  })

  test("a stem named after a performer goes on their mic's or instrument's channel", async ({
    request,
  }) => {
    const before = await tool<Scanned>(request, 'recording_import_scan', {
      path: folder,
    })
    // No channel is named after them: nothing ties the stems to 14 or 9 yet.
    expect(before.tracks.map((t) => t.channel)).not.toContain(14)
    expect(before.tracks.map((t) => t.channel)).not.toContain(9)

    const miriam = await tool<{ id: string }>(request, 'performer_set', {
      name: 'Miriam Tulbure',
    })
    const daniel = await tool<{ id: string }>(request, 'performer_set', {
      name: 'Daniel Oprea',
    })
    performers.push(miriam.id, daniel.id)
    const mic = await tool<{ id: string }>(request, 'room_set_mic', {
      name: 'Amvon',
      input: { channel: 14 },
    })
    mics.push(mic.id)
    const guitar = await tool<{ id: string }>(request, 'room_set_source', {
      name: 'Acoustic',
      kind: 'acoustic-guitar',
      inputs: [{ channel: 9 }],
    })
    sources.push(guitar.id)
    await tool(request, 'room_link_performer', {
      performerId: miriam.id,
      micIds: [mic.id],
    })
    await tool(request, 'room_link_performer', {
      performerId: daniel.id,
      sourceIds: [guitar.id],
    })

    const plan = await tool<Scanned>(request, 'recording_import_scan', {
      path: folder,
    })
    expect(plan.tracks.map((t) => [t.name, t.channel, t.reason])).toEqual([
      [
        'Miriam Tulbure',
        14,
        {
          key: 'import.performerOn',
          params: { name: 'Miriam Tulbure', channel: 14 },
        },
      ],
      [
        'Daniel Oprea',
        9,
        {
          key: 'import.performerOn',
          params: { name: 'Daniel Oprea', channel: 9 },
        },
      ],
    ])
  })
})
