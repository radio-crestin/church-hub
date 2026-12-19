import { type PlanText, text } from '../../planText/planText'

const KEYS: Record<string, string> = { main: 'xlr', aux: 'aux', p16: 'p16' }

/** An X32 output named from one of its addresses: `/outputs/p16/09/src` → "P16 (Ultranet) output 9". */
export function x32OutputLabel(address: string): PlanText {
  const [, port = '', n = ''] =
    /^\/outputs\/(main|aux|p16)\/(\d\d)\//.exec(address) ?? []
  return text(`label.output.${KEYS[port] ?? 'xlr'}`, { n: Number(n) })
}
