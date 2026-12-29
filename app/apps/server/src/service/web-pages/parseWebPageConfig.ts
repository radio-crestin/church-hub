import type { WebPageConfig } from './types'
import { withoutSignIn } from './withoutSignIn'

const MAX_TITLE = 200

/** A web page item's settings, or null when they are none. */
export function parseWebPageConfig(value: unknown): WebPageConfig | null {
  const { url, title } = (value ?? {}) as Partial<WebPageConfig>
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null
  if (!URL.canParse(url)) return null
  const address = withoutSignIn(new URL(url))
  const name = typeof title === 'string' ? title.trim().slice(0, MAX_TITLE) : ''
  return { url: address.href, title: name || address.hostname }
}
