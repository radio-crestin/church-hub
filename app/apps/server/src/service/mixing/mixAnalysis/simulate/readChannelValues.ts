import { readTargetParams } from '../../console/readTargetParams'
import type { MixParamValue } from '../../types'

/** A channel's values on the connected console now, by address, its preamp's among them, and its preamp's path. */
export async function readChannelValues(channel: number): Promise<{
  current: Map<string, MixParamValue>
  headamp: string | null
}> {
  const params = await readTargetParams({ kind: 'channel', number: channel })
  const current = new Map<string, MixParamValue>()
  for (const param of params) {
    if (param.value !== null) current.set(param.address, param.value)
  }
  const preamp = params.find((p) => p.target.kind === 'headamp')
  return {
    current,
    headamp: preamp ? preamp.address.replace(/[^/]+$/, '') : null,
  }
}
