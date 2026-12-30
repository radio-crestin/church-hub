import { expect } from '@playwright/test'
import { RTCPeerConnection } from 'werift'

import {
  createUnframer,
  sendFramed,
} from '../../src/features/remote-access/tunnel/framing'
import type {
  ComputerMessage,
  PhoneMessage,
} from '../../src/features/remote-access/tunnel/tunnelProtocol'

interface DirectLink {
  port: number
  ufrag: string
  pwd: string
  fingerprint: string
}

/** A device on the church network that is no browser: it can do what none of ours does. */
export interface LinkDevice {
  say(message: PhoneMessage): void
  answers: ComputerMessage[]
  /** How much it was sent so far, in characters. */
  received: number
  /** It says it is there, but takes nothing it is sent. */
  takes: boolean
  /** Says it on another channel of the same connection; answers what came back there. */
  sayAside(message: PhoneMessage): string[]
  close(): Promise<void>
}

/** Calls the computer on its direct link, as openDirectTunnel.ts does; `networkPort`: across that network (openNetwork). */
export async function openLinkDevice(
  lanPort: number,
  networkPort?: number,
): Promise<LinkDevice> {
  const door = await fetch(`http://127.0.0.1:${lanPort}/api/direct-link`)
  const { data } = (await door.json()) as { data: { link: DirectLink } }
  const { ufrag, pwd, fingerprint } = data.link
  const port = networkPort ?? data.link.port
  const pc = new RTCPeerConnection({
    iceServers: [],
    iceUseIpv6: false,
    iceAdditionalHostAddresses: ['127.0.0.1'],
  })
  const channel = pc.createDataChannel('church-hub')
  const device: LinkDevice = {
    say: (message) => sendFramed((text) => channel.send(text), message),
    answers: [],
    received: 0,
    takes: true,
    sayAside: (message) => {
      const aside = pc.createDataChannel('church-hub')
      const heard: string[] = []
      aside.onMessage.subscribe((text) => heard.push(String(text)))
      aside.stateChange.subscribe((state) => {
        if (state === 'open') sendFramed((text) => aside.send(text), message)
      })
      return heard
    },
    close: () => pc.close(),
  }
  const receive = createUnframer((message) =>
    device.answers.push(message as ComputerMessage),
  )
  channel.onMessage.subscribe((text) => {
    device.received += text.length
    receive(String(text))
  })
  await pc.setLocalDescription(await pc.createOffer())
  await pc.setRemoteDescription({
    type: 'answer',
    sdp: [
      'v=0',
      'o=- 1 1 IN IP4 0.0.0.0',
      's=-',
      't=0 0',
      'a=ice-lite',
      'a=group:BUNDLE 0',
      `m=application ${port} UDP/DTLS/SCTP webrtc-datachannel`,
      'c=IN IP4 0.0.0.0',
      `a=candidate:1 1 udp 2130706431 127.0.0.1 ${port} typ host`,
      'a=end-of-candidates',
      `a=ice-ufrag:${ufrag}`,
      `a=ice-pwd:${pwd}`,
      `a=fingerprint:sha-256 ${fingerprint}`,
      'a=setup:active',
      'a=mid:0',
      'a=sctp-port:5000',
      'a=max-message-size:262144',
      '',
    ].join('\r\n'),
  })
  await expect.poll(() => channel.readyState).toBe('open')
  // What says "taken" back to the computer, for each packet.
  const sctp = channel.sctp.sctp as unknown as { sendSack(): Promise<void> }
  const sendSack = sctp.sendSack.bind(sctp)
  sctp.sendSack = async () => {
    if (device.takes) await sendSack()
  }
  return device
}
