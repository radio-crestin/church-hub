import { pad2 } from '@church-hub/mixer-osc'

/** The socket an X Air channel takes. */
export function xairInsrcAddress(channel: number): string {
  return `/ch/${pad2(channel)}/config/insrc`
}
