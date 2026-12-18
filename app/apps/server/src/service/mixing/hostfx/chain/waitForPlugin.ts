import { callEngine } from '../engine/callEngine'
import type { EngineStatus } from '../engine/statusTypes'
import { describeHosted } from '../plugins/describeHosted'
import { hostedSettled } from '../plugins/hostedSettled'

/** How long adding or setting an installed plug-in waits for it to load. */
export const PLUGIN_LOAD_MS = 20_000
const CHECK_MS = 300

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Waits while the call that loaded it runs, up to PLUGIN_LOAD_MS, until the
 * plug-in runs or gives up (failed, crashed for good); its state then.
 */
export async function waitForPlugin(slotId: string, effectId: string) {
  const deadline = Date.now() + PLUGIN_LOAD_MS
  for (;;) {
    const status = (await callEngine('fx.status', {})) as EngineStatus
    const effect = status.slots
      .find((s) => s.id === slotId)
      ?.effects.find((e) => e.id === effectId)
    const settled =
      hostedSettled(effect?.hosted) || effect?.notInstalled === true
    if (settled || Date.now() >= deadline) {
      const sampleRate = status.device?.sampleRate ?? 48000
      return {
        ...(effect?.notInstalled
          ? {
              state: 'failed',
              message: `${effectId}'s plug-in isn't installed (or not found yet: scan for plug-ins).`,
            }
          : describeHosted(effect?.hosted, sampleRate)),
        name: effect?.hosted?.name ?? effectId,
        settled,
      }
    }
    await sleep(CHECK_MS)
  }
}

export type PluginState = Awaited<ReturnType<typeof waitForPlugin>>
