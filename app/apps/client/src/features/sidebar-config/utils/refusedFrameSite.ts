/**
 * Sites that refuse to be shown inside another site (X-Frame-Options or a
 * CSP frame-ancestors), by host, with the name to open them by. A browser
 * can't tell from the page, so they are named here.
 */
const SITES_THAT_REFUSE_FRAMES: Record<string, string> = {
  'web.whatsapp.com': 'WhatsApp Web',
}

/** The site's name when `url` is on a site that refuses frames, else null. */
export function refusedFrameSite(url: string): string | null {
  try {
    return SITES_THAT_REFUSE_FRAMES[new URL(url).hostname] ?? null
  } catch {
    return null
  }
}
