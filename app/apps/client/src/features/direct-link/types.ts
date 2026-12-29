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
