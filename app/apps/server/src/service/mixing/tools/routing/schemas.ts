import { z } from 'zod'

/** What an X Air multitrack records: the channel strips (tap IN) or, when asked, the input sockets (tap AIN). */
export const recordSourceArg = z
  .enum(['channels', 'sockets'])
  .default('channels')
  .describe(
    'X Air: "channels" (default) records one track per channel strip (USB sends at tap IN, after the input patch); "sockets" records the analog input sockets themselves (tap AIN, before the patch), e.g. a socket no channel takes. Only when the user asks for sockets.',
  )
