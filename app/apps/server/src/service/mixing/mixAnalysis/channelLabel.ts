/** A channel's label with its name: `Ch 3 "Pastor"`. */
export function channelLabel(
  channel: number,
  names: Record<string, string>,
): string {
  const name = names[String(channel)]
  return name ? `Ch ${channel} "${name}"` : `Ch ${channel}`
}
