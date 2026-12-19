import { type FxParamDef, fxParam } from '@church-hub/mixer-osc'

import type { ConsoleSession } from './consoleSession'

const FX_PAR = /^\/fx\/(\d)\/par\/(\d{2})$/

/** Whether the address is an effect slot's setting (`/fx/N/par/NN`). */
export const isFxParAddress = (address: string) => FX_PAR.test(address)

/**
 * An X Air effect setting's definition in the effect its slot holds now
 * (xair-fx-table: its name, unit, range, choices); undefined for any other
 * address, another console, or a slot whose effect isn't known.
 */
export function xairFxParamDef(
  session: ConsoleSession,
  address: string,
): FxParamDef | undefined {
  const fx = FX_PAR.exec(address)
  if (session.address.kind !== 'xair' || !fx?.[1] || !fx[2]) return undefined
  const type = session.values.get(`/fx/${fx[1]}/type`)
  return typeof type === 'string' ? fxParam(type, Number(fx[2])) : undefined
}
