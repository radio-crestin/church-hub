import { expect, test } from '@playwright/test'

import {
  AI_MIXING,
  type AiMixingChurch,
  type AiMixingCopy,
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
 * before AI Mixing's source is hidden, OBS put back shows AI Mixing before the mix leaves, and a switch that can't be
 * made leaves OBS as it was. AI Mixing's sound is no choice (CH-423): a church updated from v0.1.119 with it chosen
 * keeps it as OBS's own, and still gets it back after a switch made there. Against a stand-in console, a mock OBS, and FFmpeg reading the feed as OBS does.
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

/** What OBS was told to change since its request number `from`. */
const changesSince = (church: AiMixingChurch, from: number) =>
  church.obs
    .requests()
    .slice(from)
    .filter((r) => CHANGES.test(r))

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
    expect((await church.copy()).copied).toBeNull()
  })

  test('it comes over as the console connects, all of it as it was, and OBS is left alone', async () => {
    church.obs.setStreaming(false)
    await expect.poll(async () => (await church.sound()).live).toBe(false)
    hall = await church.hall()
    await church.reconnect(hall)
    await expect
      .poll(async () => (await church.copy()).copied, {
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

    expect(await church.sound()).toMatchObject({ source: null, playsOwn: true })
    expect((await church.copy()).copied?.left.map((said) => said.key)).toEqual([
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
    expect((await church.copy()).copied).not.toBeNull()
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
    expect(await chosen('mixer')).toMatchObject({
      source: 'church-hub',
      waiting: 'mixer',
    })
    expect(church.obs.shownIn(AI_MIXING)).toEqual([])
    expect(church.obs.shownIn(MIX)).toContain('Live')
    // Choosing what OBS plays now forgets it.
    expect((await chosen('church-hub')).waiting).toBeNull()
    church.obs.setStreaming(false)
    await expect.poll(async () => (await church.sound()).live).toBe(false)
  })

  test('OBS put back: AI Mixing is where it was before the mix leaves OBS', async () => {
    const before = church.obs.requests().length
    expect(await church.tool('obs_sound_put_back')).toMatchObject({
      source: null,
      playsOwn: true,
      setSince: null,
    })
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
    expect(await church.sound()).toMatchObject({ source: null, playsOwn: true })
    expect(portless(await church.config())).toEqual(portless(own))
    await church.stopReaders()
  })

  test("a mix OBS doesn't read leaves AI Mixing playing, and says why", async () => {
    expect(await refusal(church, 'church-hub')).toBe('obsSound.notHeard')
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
    await expect.poll(() => church.obs.shownIn(MIX)).toEqual([])
    expect(portless(await church.config())).toEqual(portless(own))
    expect(await church.sound()).toMatchObject({ source: null, playsOwn: true })
  })

  test("a church updated with AI Mixing chosen keeps hearing it as OBS's own sound", async () => {
    await church.tool('obs_sound_set', { source: 'ai-mixing' }, 400)
    await church.saveSound({
      source: 'ai-mixing',
      waiting: 'ai-mixing',
      failed: { key: 'obsSound.noAiMixing' },
    })
    const before = church.obs.requests().length
    await church.restart()
    await church.connectPractice()
    await church.look()
    expect(await church.sound()).toMatchObject({
      source: null,
      playsOwn: true,
      waiting: null,
      problem: null,
    })
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
    expect(church.obs.shownIn(BACKUP)).toEqual(['Live'])
    expect(changesSince(church, before)).toEqual([])
  })

  test('a church that switched before the update still puts AI Mixing back', async () => {
    const switched = church.tool('obs_sound_set', { source: 'church-hub' })
    await church.playMix()
    await switched
    expect(church.obs.shownIn(AI_MIXING)).toEqual([])
    // As v0.1.119 saved it: what OBS played before was a choice then.
    const saved = await church.savedSound()
    await church.saveSound({
      ...saved,
      before: { ...(saved.before as object), source: 'ai-mixing' },
    })
    await church.tool('obs_sound_put_back')
    expect(await church.sound()).toMatchObject({ source: null, playsOwn: true })
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
    expect(church.obs.shownIn(BACKUP)).toEqual(['Live'])
    await expect.poll(() => church.obs.shownIn(MIX)).toEqual([])
    await church.stopReaders()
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
    expect(await ask('broadcast_ai_mixing', {})).toBe(200)
    expect(await ask('broadcast_ai_mixing_copy', {})).toBe(403)
  })
})

/** The copy asked for by hand (CH-423), where the automatic one had a reason not to run. */
test.describe("Mixing: AI Mixing's setup offered to an empty virtual mixer", () => {
  let church: AiMixingChurch

  test.beforeAll(async () => {
    church = await aiMixingChurch()
    await church.start()
    await church.connectObs()
    await expect
      .poll(async () => (await church.sound()).obsConnected)
      .toBe(true)
  })

  test.afterAll(() => church.close())

  const why = async () => (await church.copy()).why?.key ?? null
  const cannot = (reason: string) => `aiMixing.cannot.${reason}`
  const refusedCopy = async () =>
    (
      await church.tool<{ data: { text: { key: string } } }>(
        'broadcast_ai_mixing_copy',
        {},
        409,
      )
    ).data.text.key

  test('OBS is never given the empty mix, nor promised it during a service', async () => {
    expect(await refusal(church, 'church-hub')).toBe('obsSound.emptyMix')
    church.obs.setStreaming(true)
    await expect.poll(async () => (await church.sound()).live).toBe(true)
    expect(await refusal(church, 'church-hub')).toBe('obsSound.emptyMix')
    expect(await church.sound()).toMatchObject({
      source: null,
      playsOwn: true,
      waiting: null,
    })
    church.obs.setStreaming(false)
    await expect.poll(async () => (await church.sound()).live).toBe(false)
  })

  test('it says what keeps the setup from being copied', async () => {
    expect(await church.copy()).toMatchObject({
      offered: true,
      why: { key: cannot('noConsole') },
      copied: null,
    })
    // OBS has its source: this church used it, whatever is on this computer.
    church.aiMixing.setMix(null)
    expect(await church.copy()).toMatchObject({
      offered: true,
      why: { key: cannot('notFound') },
    })
    church.aiMixing.setMix('{')
    expect(await why()).toBe(cannot('unreadable'))
    const { config } = aiMixingBroadcast()
    church.aiMixing.setMix(
      JSON.stringify({ enabled: true, config: { ...config, channels: [] } }),
    )
    expect(await why()).toBe(cannot('noChannels'))
    church.aiMixing.restore()

    await church.connectPractice()
    expect(await why()).toBe(cannot('practice'))
    expect(await refusedCopy()).toBe(cannot('practice'))

    // The console connects during a service: the copy doesn't come by itself.
    church.obs.setStreaming(true)
    await expect.poll(async () => (await church.sound()).live).toBe(true)
    await church.connectConsole()
    await expect.poll(why).toBe(cannot('live'))
    church.obs.setStreaming(false)
    await expect.poll(why).toBeNull()
  })

  test('copied when asked, once, and OBS keeps the sound it has', async () => {
    const before = church.obs.requests().length
    const { offered, copied } = await church.tool<AiMixingCopy>(
      'broadcast_ai_mixing_copy',
    )
    expect(offered).toBe(false)
    expect(copied?.left.map(({ key }) => key)).toContain('aiMixing.left.plugin')
    expect((await church.config()).channels.map(({ name }) => name)).toEqual([
      'Pastor',
      'Vocal',
      'Vocal 2',
    ])
    expect(await church.tool('broadcast_status')).toMatchObject({
      enabled: false,
      running: false,
    })
    expect(await church.sound()).toMatchObject({ source: null, playsOwn: true })
    expect(changesSince(church, before)).toEqual([])
    expect(church.aiMixing.untouched()).toBe(true)

    // What is there now is never copied over.
    expect(await refusedCopy()).toBe(cannot('notEmpty'))
    // Undone, the mix is empty: offered again.
    await church.undo((await church.lastGroup()).groupId)
    expect(await church.copy()).toMatchObject({
      offered: true,
      why: null,
      copied: null,
    })
  })
})
