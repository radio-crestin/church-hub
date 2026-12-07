/** Where the relay keeps a channel's state in its KV. */
export const sharedScreenKeys = {
  snapshot: (channel: string) => `ss:snapshot:${channel}`,
  revoked: (channel: string) => `ss:revoked:${channel}`,
  blob: (channel: string, hash: string) => `ss:blob:${channel}:${hash}`,
}
