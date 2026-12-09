/** Where the relay keeps a channel's state in its KV. */
export const sharedScreenKeys = {
  snapshot: (channel: string) => `ss:snapshot:${channel}`,
  revoked: (channel: string) => `ss:revoked:${channel}`,
  blob: (channel: string, hash: string) => `ss:blob:${channel}:${hash}`,
  /** The church's bucket object a gallery file of the channel is read from. */
  media: (channel: string, hash: string) => `ss:media:${channel}:${hash}`,
}
