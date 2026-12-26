import { expect, test } from '@playwright/test'

import {
  AI_MIXING,
  type AiMixingChurch,
  aiMixingChurch,
  BACKUP,
  MIX,
  type MixConfig,
} from './helpers/ai-mixing-church'
import { aiMixingBroadcast } from './helpers/ai-mixing-setup'
import { createUser, loginToken } from './helpers/mixing-user'
import { rawRequest } from './helpers/raw-request'

/**
 * AI Mixing's virtual mixer in Church Hub (CH-381): it comes over by itself as the console connects, once, with every
 * setting and its sound card, never while a service is live; its files are only read, OBS keeps playing AI Mixing,
 * and one undo puts back what was here. Then whose sound OBS plays is one choice: Church Hub's mix is heard in OBS
 * before AI Mixing's source is hidden, the other way AI Mixing is shown before the mix leaves, and a switch that
 * can't be made leaves OBS as it was. Against a stand-in console, a mock OBS, and FFmpeg reading the feed as OBS does.
 */

test.describe.configure({ mode: 'serial' })

/** Requests that change something in OBS. */
const CHANGES = /^(Set|Create|Remove)/

const refusal = async (
  church: AiMixingChurch,
  source: string,
): Promise<string> =>
  (
    await church.tool<{ data: { text: { key: string } } }>(
      'obs_sound_set',
      { source },
      409,
    )
  ).data.text.key

/** The setup without the port of OBS's input, which is picked at the first switch and kept. */
const portless = ({ output, ...mix }: MixConfig) => ({
  ...mix,
  output: { ...output, port: 0 },
})

test.describe("Mixing: AI Mixing's virtual mixer and OBS's sound", () => {
  let church: AiMixingChurch
  let own: MixConfig
  let hall: string

  test.beforeAll(async () => {
    church = await aiMixingChurch()
    await church.start()
    const now = await church.config()
    own = (
      await church.tool<{ config: MixConfig }>('broadcast_apply', {
        label: 'Own setup',
        config: {
          ...now,
          channels: [{ name: 'Mine', source: 1, follow: 'alwaysOn' }],
        },
      })
    ).config
  })

  test.afterAll(() => church.close())

  test('nothing comes over while a service is live', async () => {
    // Streaming as Church Hub connects: it reads OBS's state then.
    church.obs.setStreaming(true)
    await church.connectObs()
    await expect.poll(async () => (await church.sound()).live).toBe(true)
    await church.connectConsole()
    await expect
      .poll(() => church.server.log)
      .toContain("AI Mixing's virtual mixer isn't brought over now")
    expect(await church.config()).toEqual(own)
    expect((await church.sound()).broughtOver).toBeNull()
  })

  test('it comes over as the console connects, all of it as it was, and OBS is left alone', async () => {
    church.obs.setStreaming(false)
    await expect.poll(async () => (await church.sound()).live).toBe(false)
    hall = (
      (await (await church.request.get('/api/mixing/consoles')).json()).data
        .consoles as { id: string; name: string }[]
    ).find((c) => c.name === 'Hall')!.id
    await church.reconnect(hall)
    await expect
      .poll(async () => (await church.sound()).broughtOver, {
        timeout: 15_000,
      })
      .not.toBeNull()

    const from = aiMixingBroadcast().config
    const now = await church.config()
    expect(now).toMatchObject({
      channels: [
        {
          name: 'Pastor',
          source: 9,
          follow: 'alwaysOn',
          strip: from.channels[0]?.strip,
          inserts: [
            {
              id: 'eq',
              effect: 'ss-eq',
              params: { hpfHz: 110 },
              bypass: false,
            },
            { id: 'comp', effect: 'bus-comp', bypass: true },
          ],
        },
        {
          name: 'Vocal',
          source: 13,
          strip: {
            group: 1,
            faderDb: -6,
            pan: 0,
            sendsDb: [-90, -90, -90, -90],
          },
          inserts: [{ effect: 'de-esser', preset: null }],
        },
        {
          name: 'Vocal 2',
          source: 14,
          inserts: [{ id: 'duck', keyGroup: 0 }],
        },
      ],
      // AI Mixing never lets a group's effect hear another group: it comes as it sounded.
      groups: [
        { name: 'Speech', faderDb: 0 },
        {
          name: 'Band',
          faderDb: -2,
          inserts: [{ id: 'duck', keyGroup: null }],
        },
      ],
      fx: [{ name: 'Plate', faderDb: -4, inserts: [{ effect: 'plate' }] }],
      master: { faderDb: -1, inserts: [{ effect: 'ss-limiter' }] },
      targetLufs: -14,
      detect: from.detect,
      rules: from.rules,
      // Where the mix goes stays this computer's: nowhere yet.
      output: { target: 'none', backup: [31, 32] },
    })
    // The profile keeps its settings but those of the plug-in and of a delay.
    expect(now.profiles).toEqual([
      {
        name: 'Sermon',
        channels: [{ name: 'Vocal', on: false }],
        inserts: [
          { at: 'Pastor', insert: 'eq', params: { hpfHz: 130 } },
          { at: 'Master', insert: 'lim', params: {} },
        ],
      },
    ])
    // The sound card it ran on, for this console, and its buffer.
    const { changes } = (
      await (await church.request.get('/api/mixing/changes?limit=10')).json()
    ).data as {
      changes: {
        reason: string
        change: { param: string }
        after: unknown
      }[]
    }
    const brought = changes.filter((c) => c.reason === 'import:ai-mixing')
    expect(brought[0]?.change.param, 'what Undo names').toBe('config')
    expect(brought.map((c) => c.change.param).sort()).toEqual([
      'bufferFrames',
      `card/${hall}`,
      'config',
    ])
    expect(brought.find((c) => c.change.param === 'bufferFrames')?.after).toBe(
      128,
    )
    expect(
      JSON.parse(
        String(brought.find((c) => c.change.param === `card/${hall}`)?.after),
      ),
    ).toMatchObject({ id: 'null', sampleRate: 48000 })

    const sound = await church.sound()
    expect(sound).toMatchObject({
      source: 'ai-mixing',
      choices: ['church-hub', 'mixer', 'ai-mixing'],
    })
    expect(sound.broughtOver?.left.map((said) => said.key)).toEqual([
      'aiMixing.left.plugin',
      'aiMixing.left.preset',
      'aiMixing.left.renamed',
      'aiMixing.left.busKey',
      'aiMixing.left.profileDelay',
      'aiMixing.left.hostFx',
      'aiMixing.left.quietLevels',
      'aiMixing.left.limiter',
    ])
    expect(church.aiMixing.untouched()).toBe(true)
    expect(church.obs.requests().filter((r) => CHANGES.test(r))).toEqual([])
  })

  test('one undo puts back what was here, and it never comes over again', async () => {
    const last = await church.lastGroup()
    expect(last.reason).toBe('import:ai-mixing')
    await church.undo(last.groupId)
    expect(await church.config()).toEqual(own)

    await church.server.stop()
    await church.start()
    await expect
      .poll(
        async () => {
          const res = await church.request.get('/api/mixing/status')
          return (await res.json()).data.state
        },
        { timeout: 20_000 },
      )
      .toBe('connected')
    await church.reconnect(hall)
    expect((await church.sound()).broughtOver).not.toBeNull()
    expect(await church.config()).toEqual(own)
  })

  test("Church Hub's mix is heard in OBS before AI Mixing is hidden there", async () => {
    await church.connectPractice()
    await expect
      .poll(async () => (await church.sound()).obsConnected)
      .toBe(true)
    const switched = church.tool<{ source: string }>('obs_sound_set', {
      source: 'church-hub',
    })
    await expect
      .poll(() => church.obs.shownIn(MIX), { timeout: 15_000 })
      .toContain('Live')
    // OBS has the source and doesn't read it yet: AI Mixing still plays.
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
    await church.playMix()
    expect((await switched).source).toBe('church-hub')

    expect(church.obs.shownIn(AI_MIXING)).toEqual([])
    expect(church.obs.shownIn(BACKUP)).toEqual([])
    expect(church.obs.shownIn(MIX)).toContain('Live')
    // Hidden, never removed or muted: AI Mixing's plug-in unmutes itself.
    expect(church.obs.requests()).not.toContain(`RemoveInput ${AI_MIXING}`)
    const { output } = await church.tool<{
      output: { obs: { otherAudio: string[] } }
    }>('broadcast_status')
    expect(output.obs.otherAudio).toEqual([])
  })

  test('nothing is switched while a service is live: the choice waits', async () => {
    church.obs.setStreaming(true)
    await expect.poll(async () => (await church.sound()).live).toBe(true)
    const chosen = (source: string) =>
      church.tool<{ source: string; waiting: string | null }>('obs_sound_set', {
        source,
      })
    expect(await chosen('ai-mixing')).toMatchObject({
      source: 'church-hub',
      waiting: 'ai-mixing',
    })
    expect(church.obs.shownIn(AI_MIXING)).toEqual([])
    expect(church.obs.shownIn(MIX)).toContain('Live')
    // Choosing what OBS plays now forgets it.
    expect((await chosen('church-hub')).waiting).toBeNull()
    church.obs.setStreaming(false)
    await expect.poll(async () => (await church.sound()).live).toBe(false)
  })

  test('AI Mixing is back where it was before the mix leaves OBS', async () => {
    const before = church.obs.requests().length
    const { source } = await church.tool<{ source: string }>('obs_sound_set', {
      source: 'ai-mixing',
    })
    expect(source).toBe('ai-mixing')
    // Only what Church Hub hid: the scene where someone hid it by hand stays so.
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
    expect(church.obs.shownIn(BACKUP)).toEqual(['Live'])
    await expect.poll(() => church.obs.shownIn(MIX)).toEqual([])
    const made = church.obs.requests().slice(before)
    const shown = made.lastIndexOf('SetSceneItemEnabled Sound true')
    expect(shown).toBeGreaterThanOrEqual(0)
    expect(made.indexOf(`RemoveInput ${MIX}`)).toBeGreaterThan(shown)
    expect(await church.tool('broadcast_status')).toMatchObject({
      enabled: false,
    })
    await church.stopReaders()
  })

  test('one undo of the switch brings AI Mixing back too', async () => {
    const switched = church.tool('obs_sound_set', { source: 'church-hub' })
    await church.playMix()
    await switched
    expect(church.obs.shownIn(AI_MIXING)).toEqual([])
    await church.undo((await church.lastGroup()).groupId)
    await expect
      .poll(() => church.obs.shownIn(AI_MIXING))
      .toEqual(['Live', 'Sound'])
    await expect.poll(() => church.obs.shownIn(MIX)).toEqual([])
    expect((await church.sound()).source).toBe('ai-mixing')
    expect(portless(await church.config())).toEqual(portless(own))
    await church.stopReaders()
  })

  test("a mix OBS doesn't read leaves AI Mixing playing, and says why", async () => {
    expect(await refusal(church, 'church-hub')).toBe('obsSound.notHeard')
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
    await expect.poll(() => church.obs.shownIn(MIX)).toEqual([])
    expect(portless(await church.config())).toEqual(portless(own))
    expect(await church.sound()).toMatchObject({ source: 'ai-mixing' })
  })

  test('only who may set the mixer up switches it', async () => {
    const { baseURL } = church.server
    const userId = await createUser(church.request, [
      'mixing.view',
      'mixing.control',
    ])
    const token = await loginToken(baseURL, userId)
    const ask = async (name: string, body: object) =>
      (
        await rawRequest(baseURL, `/api/mixing/tools/${name}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `user_auth=${token}`,
          },
          body: JSON.stringify(body),
        })
      ).status
    expect(await ask('obs_sound', {})).toBe(200)
    expect(await ask('obs_sound_set', { source: 'church-hub' })).toBe(403)
  })
})
