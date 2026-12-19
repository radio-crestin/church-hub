import type { HostFxRequest } from '../../hostfx/types'

/** The slot request from a tool's input, without the tool's own fields. */
export function requestOf({
  kind,
  name,
  bus,
  fxSend,
  channel,
  returnTo,
  stereo,
  usbSend,
  usbReturn,
  rename,
}: HostFxRequest): HostFxRequest {
  return {
    kind,
    name,
    ...(bus !== undefined && { bus }),
    ...(fxSend !== undefined && { fxSend }),
    ...(channel !== undefined && { channel }),
    ...(returnTo !== undefined && { returnTo }),
    ...(stereo !== undefined && { stereo }),
    ...(usbSend !== undefined && { usbSend }),
    ...(usbReturn !== undefined && { usbReturn }),
    ...(rename && { rename }),
  }
}
