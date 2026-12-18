import type { HostFxRequest } from '../types'

/** The X Air FX return (1-4) a request sends back to, if any. */
export function fxReturnTarget(
  request?: Pick<HostFxRequest, 'returnTo'>,
): number | undefined {
  const to = request?.returnTo
  return typeof to === 'object' && to?.kind === 'fxreturn'
    ? to.number
    : undefined
}
