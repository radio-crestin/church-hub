import { connectedSession } from '../console/consoleConnection'
import { parameterMeta } from '../console/consoleParameters'
import { currentValue } from '../console/currentValue'
import { mixParamOfAddress } from '../console/mixParamOfAddress'
import { mixParamAddress } from '../console/mixValueAddress'
import { fromConsoleValue } from '../console/paramValue'
import type { MixParam, MixParamValue, MixTarget } from '../types'

export type ParameterRef =
  | { address: string }
  | { target: MixTarget; param: MixParam }

/**
 * What the console has now for each parameter, by OSC address or by target
 * and name, with its description and unit. AI Mixing: osc_get_parameter, /osc-get.
 */
export async function getParameters(refs: ParameterRef[]): Promise<
  {
    target: MixTarget
    param: MixParam
    address: string
    description: string
    unit: string | null
    value: MixParamValue
  }[]
> {
  const session = connectedSession()
  const kind = session.address.kind
  const addresses = refs.map((ref) =>
    'address' in ref
      ? (() => {
          const own = mixParamOfAddress(ref.address)
          return mixParamAddress(kind, own.target, own.param)
        })()
      : mixParamAddress(kind, ref.target, ref.param),
  )
  const values = []
  for (const address of addresses) {
    const meta = parameterMeta(kind, address)
    const raw = await currentValue(session, address)
    values.push({
      ...mixParamOfAddress(address),
      address,
      description: meta?.description ?? address,
      unit: meta?.unit ?? null,
      value: fromConsoleValue(meta, raw),
    })
  }
  return values
}
