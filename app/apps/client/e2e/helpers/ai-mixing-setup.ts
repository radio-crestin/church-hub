import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { TEST_USER_HOME } from '../../playwright.config'

/** Where AI Mixing keeps its settings under the test server's home, by system. */
const SETTINGS =
  process.platform === 'win32'
    ? 'AppData/Roaming'
    : process.platform === 'darwin'
      ? 'Library/Application Support'
      : '.config'
export const AI_MIXING_FOLDER = join(
  TEST_USER_HOME,
  SETTINGS,
  'io.bringes.ai-mixing',
)

const insert = (id: string, effect: string, more: object = {}) => ({
  id,
  effect,
  preset: null,
  params: {},
  bypass: false,
  state: null,
  keyGroup: null,
  ...more,
})

/**
 * broadcast.json as AI Mixing writes it: three channels (two of one name, one with an installed plug-in), a keyed
 * channel and group, an effects bus, a profile picked by a scene and by what it hears.
 */
export const aiMixingBroadcast = () => ({
  enabled: true,
  config: {
    channels: [
      {
        name: 'Pastor',
        source: 9,
        follow: 'alwaysOn',
        strip: {
          trimDb: 2.5,
          invert: false,
          delayMs: 4.2,
          faderDb: -3,
          pan: -0.25,
          group: 0,
          sendsDb: [-18, -90, -90, -90],
        },
        inserts: [
          insert('eq', 'ss-eq', { params: { hpfHz: 110 } }),
          insert('verb', 'vst3:565354414152', { state: 'AAAA' }),
          insert('comp', 'bus-comp', { bypass: true }),
        ],
      },
      {
        name: 'Vocal',
        source: 13,
        follow: 'console',
        strip: { group: 1, faderDb: -6 },
        inserts: [insert('de', 'de-esser', { preset: 'No such preset' })],
      },
      {
        name: 'Vocal',
        source: 14,
        follow: 'console',
        inserts: [insert('duck', 'bus-comp', { keyGroup: 0 })],
      },
    ],
    groups: [
      { name: 'Speech', faderDb: 0, inserts: [] },
      {
        name: 'Band',
        faderDb: -2,
        inserts: [insert('duck', 'bus-comp', { keyGroup: 0 })],
      },
    ],
    fx: [{ name: 'Plate', faderDb: -4, inserts: [insert('plate', 'plate')] }],
    master: {
      name: 'Master',
      faderDb: -1,
      inserts: [insert('lim', 'ss-limiter')],
    },
    targetLufs: -14,
    detect: {
      enabled: true,
      speech: ['Pastor'],
      team: ['Vocal'],
      room: [],
      teamDb: 22,
      teamMusicDb: 15,
      activeDb: 15,
      holdS: 5,
    },
    profiles: [
      {
        name: 'Sermon',
        channels: [{ name: 'Vocal', on: false }],
        inserts: [
          { at: 'Pastor', insert: 'eq', params: { hpfHz: 130 }, bypass: null },
          { at: 'Pastor', insert: 'verb', params: {}, bypass: true },
          {
            at: 'Master',
            insert: 'lim',
            params: { attackMs: 5 },
            bypass: null,
          },
        ],
      },
    ],
    rules: { scenes: { Pulpit: 'Sermon' }, modes: { speech: 'Sermon' } },
    output: { enabled: true, backup: [31, 32] },
  },
  quietLevels: { Pastor: -52 },
})

/** audio-engine.json: the card its engine ran on, and one Host FX chain of the console's. */
export const aiMixingEngine = (card: object = {}) => ({
  enabled: true,
  deviceId: null,
  deviceName: null,
  sampleRate: 48000,
  bufferSize: 128,
  cushionBlocks: 1,
  slots: [{ id: 'plate', name: 'Host Plate' }],
  ...card,
})

/** AI Mixing as set up on the test server's computer; what its files hold, to see they are only read. */
export function installAiMixing(card: object = {}) {
  mkdirSync(AI_MIXING_FOLDER, { recursive: true })
  const files = {
    'broadcast.json': JSON.stringify(aiMixingBroadcast()),
    'audio-engine.json': JSON.stringify(aiMixingEngine(card)),
  }
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(join(AI_MIXING_FOLDER, name), text)
  }
  return {
    untouched: () =>
      Object.entries(files).every(
        ([name, text]) =>
          readFileSync(join(AI_MIXING_FOLDER, name), 'utf8') === text,
      ),
  }
}

export const removeAiMixing = () =>
  rmSync(AI_MIXING_FOLDER, { recursive: true, force: true })
