import type { AudioEvent } from '../../audio/types'
import { callEngine } from '../engine/callEngine'
import { nextEngineEvent } from '../engine/nextEngineEvent'
import type { EngineStatus } from '../engine/statusTypes'
import { describeHosted } from '../plugins/describeHosted'
import { hostedSettled } from '../plugins/hostedSettled'

/** How long adding or setting an installed plug-in waits for it to load. */
export const PLUGIN_LOAD_MS = 20_000
/** An engine event that may have settled the effect: its own, or the engine's or a scan's. */
const touches =
  (slotId: string, effectId: string) =>
  (event: AudioEvent): boolean => {
    switch (event.event) {
      case 'fx.pluginStatus':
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
 * status is read again on each engine event that may have settled it (its
 * `fx.pluginStatus` above all), listened for before the read so none is missed.
 */
export async function waitForPlugin(slotId: string, effectId: string) {
  const deadline = Date.now() + PLUGIN_LOAD_MS
  const wanted = touches(slotId, effectId)
  for (;;) {
    const next = nextEngineEvent(wanted, deadline - Date.now())
    const status = (await callEngine('fx.status', {})) as EngineStatus
    const effect = status.slots
      .find((s) => s.id === slotId)
      ?.effects.find((e) => e.id === effectId)
    const settled =
      hostedSettled(effect?.hosted) || effect?.notInstalled === true
    if (settled || Date.now() >= deadline) {
      next.cancel()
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
    await next
  }
}

export type PluginState = Awaited<ReturnType<typeof waitForPlugin>>
