import { consoleCard, type EngineCard } from './consoleCard'
import { findInputDevice } from './findInputDevice'
import { InputsMissingError } from './inputsMissingError'
import { takesConsole } from './takesConsole'
import { MixingConflictError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'
import type { BroadcastRun } from '../engine/broadcastRun'
import { isConsoleConnected } from '../follow/isConsoleConnected'
import type { BroadcastConfig, InputDevice } from '../types'

/** The sound cards of a mix, as the engine numbers them. */
export interface MixCards {
  /** Card 0: its clock paces the mix; the console's where the mix has one, since the console's mutes go by it. */
  master: EngineCard
  /** Cards 1, 2, …; one that isn't there now is silent, and tried every few seconds. null: the console's, with none connected. */
  others: { deviceId: string | null }[]
  /** Where the console's inputs come on; null: no console now. */
  consoleDeviceId: string | null
  /** The card of a channel by its input (none: the console's). */
  cardOf: (device: InputDevice | undefined) => number
}

/** The console's card for a mix that reads from one: the connected console's, or the one a running mix still has open. */
async function consoleCardFor(
  config: BroadcastConfig,
  run: BroadcastRun,
): Promise<EngineCard | null> {
  if (!takesConsole(config)) return null
  if (isConsoleConnected()) return consoleCard()
  return run.running && run.consoleDeviceId
    ? { deviceId: run.consoleDeviceId }
    : null
}

/** The computer's inputs a mix takes, each once, in the order of its channels. */
function inputsOf({ channels }: BroadcastConfig): InputDevice[] {
  const byId = new Map(
    channels.flatMap(({ device }) => (device ? [[device.id, device]] : [])),
  )
  return [...byId.values()]
}

/**
 * Works out which sound cards a mix opens: the console's first when it reads from one, else the first of the
 * computer's inputs that is there, else (`run`: running) the card it runs on. Refused when there is nothing to run on.
 */
export async function mixCards(
  config: BroadcastConfig,
  run: BroadcastRun,
): Promise<MixCards> {
  const onConsole = await consoleCardFor(config, run)
  const inputs = await Promise.all(
    inputsOf(config).map(async (device) => {
      const found = await findInputDevice(device)
      return { device, isThere: !!found, deviceId: found?.id ?? device.id }
    }),
  )
  const running = run.running && run.deviceId ? run.deviceId : null
  const first = running ?? inputs.find((i) => i.isThere)?.deviceId ?? null
  const master = onConsole ?? (first ? { deviceId: first } : null)
  if (!master) {
    if (inputs.length > 0) {
      throw new InputsMissingError(inputs.map(({ device }) => device))
    }
    throw new MixingConflictError(
      "No console is connected, and the mix has no sound input of this computer's own",
      text('card.noInputs'),
    )
  }
  const ids: (string | null)[] = [master.deviceId]
  const cards = new Map<string, number>()
  for (const { device, deviceId } of inputs) {
    const at = ids.indexOf(deviceId)
    cards.set(device.id, at < 0 ? ids.push(deviceId) - 1 : at)
  }
  const consoleAt = onConsole
    ? 0
    : takesConsole(config)
      ? ids.push(null) - 1
      : 0
  return {
    master,
    others: ids.slice(1).map((deviceId) => ({ deviceId })),
    consoleDeviceId: onConsole?.deviceId ?? null,
    cardOf: (device) => (device ? (cards.get(device.id) ?? 0) : consoleAt),
  }
}
