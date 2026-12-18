import type { AudioEvent } from '../../audio/types'
import { callEngine } from '../engine/callEngine'
import { nextEngineEvent } from '../engine/nextEngineEvent'
import type { EngineStatus } from '../engine/statusTypes'
import { describeHosted } from '../plugins/describeHosted'
import { hostedSettled } from '../plugins/hostedSettled'

/** How long adding or setting an installed plug-in waits for it to load. */
export const PLUGIN_LOAD_MS = 20_000
/**
 * The engine says when a plug-in crashes or gives up, saves its state, ends a
 * scan or starts or stops (its events); it has no event for "loaded", so the
 * status is read again this often between them.
 */
const RECHECK_MS = 1_000

/** An engine event that may have settled the effect: its own, or the engine's or a scan's. */
const touches =
  (slotId: string, effectId: string) =>
  (event: AudioEvent): boolean => {
    switch (event.event) {
      case 'fx.pluginCrashed':
      case 'fx.pluginState':
        return event.slot === slotId && event.effect === effectId
      case 'fx.state':
      case 'fx.scanDone':
      case 'process.exited':
        return true
      default:
        return false
    }
  }

/**
 * Waits while the call that loaded it runs, up to PLUGIN_LOAD_MS, until the
 * plug-in runs or gives up (failed, crashed for good); its state then. The
 * status is read as the engine's events come (and every RECHECK_MS).
 */
export async function waitForPlugin(slotId: string, effectId: string) {
  const deadline = Date.now() + PLUGIN_LOAD_MS
  const wanted = touches(slotId, effectId)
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
    await nextEngineEvent(wanted, Math.min(RECHECK_MS, deadline - Date.now()))
  }
}

export type PluginState = Awaited<ReturnType<typeof waitForPlugin>>
