import { existsSync, readdirSync } from 'node:fs'
import { basename, extname, join } from 'node:path'

import type { EngineStatus } from './statusTypes'
import type { EnginePing, EngineSlot } from './types'
import type { CatalogView, PluginDescription } from '../plugins/types'
import type { ChainEffect } from '../types'

/** The round trip the fake engine reports. */
const FAKE_ROUND_TRIP_MS = 4.1
const SAMPLE_RATE = 48000

const slots = new Map<string, EngineSlot>()
let scannedAt: number | null = null
/** The folders `fx.setPluginFolders` gave, searched by a scan. */
let pluginFolders: string[] = []
/** What the last scan found: one effect per .vst3 or .clap bundle in the folders. */
let plugins: PluginDescription[] = []
/** The device `fx.configure` chose last: the null device until one is. */
let deviceId = 'null'
/** `fx.upsertSlot` calls still to refuse, as a restarting audio process that fails would. */
let failingUpserts = 0

/** The fake's audio process died: it forgets its slots, and refuses the next `fail` slots. */
export function killFakeEngine(fail: number): void {
  slots.clear()
  deviceId = 'null'
  failingUpserts = fail
}

const isPlugin = (effect: string) =>
  effect.startsWith('vst3:') || effect.startsWith('clap:')

function status(): EngineStatus {
  return {
    state: 'running',
    message: null,
    device: { id: deviceId, sampleRate: SAMPLE_RATE, bufferFrames: 64 },
    slots: [...slots.values()].map((slot) => ({
      id: slot.id,
      active: true,
      problem: null,
      latency: 0,
      peakIn: 0,
      peakOut: 0,
      effects: (slot.chain as ChainEffect[]).map((e) => ({
        id: e.id,
        effect: e.effect,
        bypass: e.bypass,
        latency: 0,
        cpu: 0,
        cpuPeak: 0,
        meters: {},
        ...(isPlugin(e.effect) && { notInstalled: true }),
      })),
    })),
  }
}

/** A scan without probing: each .vst3 or .clap bundle in the folders is one effect, named after its file. */
function scan(): PluginDescription[] {
  return pluginFolders.flatMap((folder) =>
    existsSync(folder)
      ? readdirSync(folder)
          .filter((name) => ['.vst3', '.clap'].includes(extname(name)))
          .map((name) => ({
            format: extname(name).slice(1) as 'vst3' | 'clap',
            uid: basename(name, extname(name)),
            name: basename(name, extname(name)),
            vendor: 'Test',
            version: '1.0.0',
            category: 'other',
            features: [],
            path: join(folder, name),
            effect: true,
          }))
      : [],
  )
}

/** No plug-ins are installed on an e2e server: a scan finds only the ones put in its folders. */
function catalog(): CatalogView {
  return {
    plugins,
    blocked: [],
    folders: pluginFolders.map((path) => ({
      path,
      format: null,
      standard: false,
      exists: existsSync(path),
    })),
    scanning: false,
    progress: [0, 0],
    scannedAt,
    available: true,
  }
}

/**
 * An in-process stand-in for the audio daemon, for e2e servers only
 * (`CHURCH_HUB_TEST_FAKE_AUDIO=true`): it keeps slots and their chains, and its ping answers a fixed round trip, so the
 * specs run without the binary or a sound card. Its plug-in scan lists the
 * bundles in the folders it was given, without running them.
 */
export function fakeEngine(action: string, args: unknown): unknown {
  const input = (args ?? {}) as Record<string, unknown>
  switch (action) {
    case 'fx.status':
      return status()
    case 'fx.configure':
      if (typeof input.deviceId === 'string')
        deviceId = input.deviceId || 'null'
      return {}
    case 'fx.meters':
      return {}
    case 'fx.upsertSlot': {
      if (failingUpserts > 0) {
        failingUpserts -= 1
        throw new Error('The audio process stopped (fake)')
      }
      const slot = input.slot as EngineSlot
      slots.set(slot.id, slot)
      return {}
    }
    case 'fx.removeSlot':
      slots.delete(String(input.id))
      return {}
    case 'fx.plugins':
      return catalog()
    case 'fx.scanPlugins':
      scannedAt = Math.floor(Date.now() / 1000)
      plugins = scan()
      return catalog()
    case 'fx.setPluginFolders':
      pluginFolders = input.folders as string[]
      return {}
    case 'fx.ping': {
      if (!slots.has(String(input.slot)))
        throw new Error(`No slot "${input.slot}"`)
      const samples = Math.round((FAKE_ROUND_TRIP_MS / 1000) * SAMPLE_RATE)
      return {
        samples,
        ms: FAKE_ROUND_TRIP_MS,
        sampleRate: SAMPLE_RATE,
        bufferFrames: 64,
        confidence: 1,
        inverted: false,
        chainLatency: 0,
        totalMs: FAKE_ROUND_TRIP_MS,
      } satisfies EnginePing
    }
    default:
      throw new Error(`Unknown audio engine action: ${action}`)
  }
}
