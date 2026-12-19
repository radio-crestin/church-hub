import type { UsbSend } from './types'

export interface SendChoice {
  /** Channels to take (every channel's send, at every point it is sent at); all channels when left out. */
  channels?: number[]
  /** The main mix too (the sends carrying Main L/R). */
  main?: boolean
}

/**
 * The sends that carry what is asked, as the routing stands, and what isn't on any send (said for the agent: a
 * routing change is the operator's, through usb_routing_set or a recording's plan).
 */
export function pickSends(
  sends: UsbSend[],
  choice: SendChoice,
): { picked: UsbSend[]; missing: string[] } {
  const wanted = choice.channels
  const isMain = (send: UsbSend) =>
    send.point === 'mix' && /^main/i.test(send.label)
  const picked = sends.filter(
    (send) =>
      (send.channel !== undefined &&
        (wanted === undefined || wanted.includes(send.channel))) ||
      (choice.main && isMain(send)) ||
      (wanted === undefined && choice.main === undefined && isMain(send)),
  )
  const missing = (wanted ?? [])
    .filter((channel) => !sends.some((send) => send.channel === channel))
    .map(
      (channel) =>
        `Channel ${channel} is on no USB send now (usb_routing_get shows what each carries; changing the routing is the operator's).`,
    )
  if (choice.main && !sends.some(isMain)) {
    missing.push(
      'The main mix is on no USB send now (an X Air can send Main L/R on two sends; an X32 through its card outputs).',
    )
  }
  return { picked, missing }
}
