import { refusalOf } from './refusalOf'
import { addEffect } from '../../hostfx/chain/addEffect'
import { setEffect } from '../../hostfx/chain/setEffect'
import { applyHostFxSlot } from '../../hostfx/slots/applyHostFxSlot'
import { mixingLogger } from '../../logger'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { requireConsoleSetup } from '../store/requireConsoleSetup'
import { upsertConsoleSetup } from '../store/upsertConsoleSetup'
import type { ConsoleSetup, HostFxSlotPlan } from '../types'

/** One of the setup's Host FX effects once applied: added (routed on the console), and the refusal when not or only partly. */
export interface SetupHostFx {
  slotId: string
  name: string
  added: boolean
  error?: string
}

/**
 * Routes the slot (the person approved its return in the setup), then its
 * effect on the preset, then the delay's tempo; what the console refused, if
 * it did.
 */
async function addOne(
  h: HostFxSlotPlan,
  caller: ToolCaller,
  routed: () => void,
): Promise<string | undefined> {
  const writer = writerOf(caller, `Console setup: ${h.name}`)
  const slot = await applyHostFxSlot(h.routing, h.slotId, true, caller)
  routed()
  if (slot.failed)
    return `The console refused ${slot.failed.address}: ${slot.failed.error}`
  const { effectId } = await addEffect(
    { slotId: h.slotId, effect: h.effect.effect, preset: h.effect.preset },
    writer,
  )
  if (h.effect.params)
    await setEffect(
      { slotId: h.slotId, effectId, params: h.effect.params },
      writer,
    )
  return undefined
}

/**
 * Adds the setup's Host FX on the computer once the console took the setup,
 * each in its own routing turn (never inside the setup's): an effect the
 * console or the engine refuses is reported and logged, the others still go
 * on. Marks on the saved setup the ones routed, so undo removes them.
 */
export async function addSetupHostFx(
  setup: ConsoleSetup,
  caller: ToolCaller,
): Promise<SetupHostFx[]> {
  const results: SetupHostFx[] = []
  for (const h of setup.plan.hostFx ?? []) {
    let added = false
    try {
      const error = await addOne(h, caller, () => {
        added = true
      })
      if (error)
        mixingLogger.warn(
          `Console setup ${setup.id}: Host FX ${h.slotId}`,
          error,
        )
      results.push({
        slotId: h.slotId,
        name: h.name,
        added,
        ...(error && { error }),
      })
    } catch (error) {
      const refused = refusalOf(error)
      mixingLogger.warn(
        `Console setup ${setup.id}: Host FX ${h.slotId} not added`,
        refused,
      )
      results.push({ slotId: h.slotId, name: h.name, added, error: refused })
    }
  }
  const saved = requireConsoleSetup(setup.id)
  upsertConsoleSetup({
    ...saved,
    plan: {
      ...saved.plan,
      hostFx: (saved.plan.hostFx ?? []).map((h) => ({
        ...h,
        added: results.some((r) => r.slotId === h.slotId && r.added),
      })),
    },
  })
  return results
}
