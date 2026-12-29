import type { RemotePairing } from '~/features/remote-access/service/remotePairing'

/** How a device calls the church computer itself on its network (the server's service/direct-link). */
export interface DirectLink {
  /** The computer's addresses on its networks, the likeliest first. */
  addresses: string[]
  port: number
  ufrag: string
  pwd: string
  /** SHA-256 of its certificate (`AB:CD:…`): a computer without it is refused. */
  fingerprint: string
}

/** Every way this device knows to the church computer. */
export interface ComputerWays {
  /** Directly, on the church network. */
  link: DirectLink | null
  /** Introduced by the relay, from anywhere. */
  relay: RemotePairing | null
}
