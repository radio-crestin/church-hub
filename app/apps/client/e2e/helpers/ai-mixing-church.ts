import type { ChildProcess } from 'node:child_process'
import { type APIRequestContext, expect } from '@playwright/test'

import { installAiMixing } from './ai-mixing-setup'
import { ExtraServer } from './extra-server'
import { startFakeX32 } from './fake-x32'
import { killAndWait } from './kill-and-wait'
import { startMockObs } from './mock-obs-websocket'
import { readFeed } from './read-feed'
import { makeTempDir, removeTempDir } from './temp-dir'

/** AI Mixing's source in OBS, and the one its plug-in plays when AI Mixing stops. */
export const AI_MIXING = 'Mixer (AI Mixing)'
export const BACKUP = 'mixer_asio'
export const MIX = 'Church Hub · Broadcast mix'

export interface ObsSound {
  source: string
  choices: string[]
  obsConnected: boolean
  live: boolean
  broughtOver: { at: number; left: { key: string }[] } | null
}

/** What the tests read of the broadcast mix's setup. */
export interface MixConfig {
  channels: { name: string; [field: string]: unknown }[]
  output: { target: string; [field: string]: unknown }
  [field: string]: unknown
}

/**
 * A church as it is before it moves to Church Hub: AI Mixing set up on the computer, OBS playing its source (in a
 * scene, and in a group of another; hidden by hand in a third) with its backup, and a console on the network. On a
 * server and a home folder of its own.
 */
export async function aiMixingChurch() {
  const home = makeTempDir('church-hub-e2e-home-')
  // The test servers have one card: the silent one.
  const aiMixing = installAiMixing(home, {
    deviceId: 'null',
    deviceName: 'Null',
  })
  const server = new ExtraServer()
  const x32 = await startFakeX32()
  const obs = await startMockObs({ scenes: ['Live', 'Songs', 'Pulpit'] })
  obs.addGroup('Sound', 'Songs')
  const source = { inputSettings: {}, muted: false }
  obs.addInput(
    { ...source, inputName: AI_MIXING, inputKind: 'ai_mixing_broadcast' },
    ['Live', 'Sound', 'Pulpit'],
  )
  obs.addInput(
    { ...source, inputName: BACKUP, inputKind: 'asio_input_capture' },
    ['Live'],
  )
  obs.setShown('Pulpit', AI_MIXING, false)
  let request: APIRequestContext
  let readers: ChildProcess[] = []

  const church = {
    aiMixing,
    obs,
    server,
    get request() {
      return request
    },
    start: async () => {
      await server.start({ CHURCH_HUB_USER_HOME: home })
      request = await server.adminRequest()
    },
    tool: async <T>(name: string, data: object = {}, status = 200) => {
      const res = await request.post(`/api/mixing/tools/${name}`, { data })
      expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
      const body = await res.json()
      return (status === 200 ? body.data : body) as T
    },
    config: async () =>
      (await church.tool<{ config: MixConfig }>('broadcast_get')).config,
    sound: () => church.tool<ObsSound>('obs_sound'),
    connectObs: async () => {
      await church.tool('obs_connect', {
        host: '127.0.0.1',
        port: obs.port,
        password: '',
      })
    },
    /** Saves the church's console and connects it. */
    connectConsole: async () => {
      const added = await request.post('/api/mixing/consoles', {
        data: { name: 'Hall', kind: 'x32', host: '127.0.0.1', port: x32.port },
      })
      expect(added.ok(), await added.text()).toBe(true)
      await church.reconnect((await added.json()).data.id)
    },
    reconnect: async (id: string) => {
      const res = await request.post(`/api/mixing/consoles/${id}/connect`)
      expect(res.ok(), await res.text()).toBe(true)
    },
    /** Its own sound card and band: Church Hub's mix runs on it without a console. */
    connectPractice: async () => {
      const res = await request.post('/api/mixing/connect', {
        data: { kind: 'practice' },
      })
      expect(res.ok(), await res.text()).toBe(true)
    },
    /** OBS's Media Source starts to read the mix once it is made. */
    playMix: async () => {
      let port = 0
      await expect
        .poll(
          async () => {
            const { output } = await church.tool<{
              output: { feeds?: { id: string; port: number; state: string }[] }
            }>('broadcast_status')
            const mix = output?.feeds?.find((feed) => feed.id === 'mix')
            port = mix?.port ?? 0
            return mix?.state
          },
          { timeout: 15_000 },
        )
        .toBe('listening')
      readers.push(readFeed(port))
    },
    stopReaders: async () => {
      await killAndWait(readers)
      readers = []
    },
    /** The change set last logged. */
    lastGroup: async () =>
      (await (await request.get('/api/mixing/changes?limit=1')).json()).data
        .changes[0] as { groupId: string; reason: string | null },
    undo: async (groupId: string) => {
      const res = await request.post(
        `/api/mixing/changes/groups/${groupId}/undo`,
        { data: { force: false } },
      )
      expect(res.status(), await res.text()).toBe(200)
      expect((await res.json()).data.refused).toEqual([])
    },
    close: async () => {
      await church.stopReaders()
      await server.dispose()
      await obs.close()
      await x32.close()
      removeTempDir(home)
    },
  }
  return church
}

export type AiMixingChurch = Awaited<ReturnType<typeof aiMixingChurch>>
