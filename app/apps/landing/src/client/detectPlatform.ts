import type { Platform } from '../release/pickDownloads'

interface UserAgentData {
  platform?: string
  getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }>
}

/** Phones and tablets get no installer: Church Hub runs on the church PC. */
export type VisitorPlatform = Platform | 'phone'

/**
 * The visitor's system, from the user agent. A Mac is Apple Silicon unless
 * the browser says it is Intel (only Chromium can tell); unknown is null.
 */
export async function detectPlatform(): Promise<VisitorPlatform | null> {
  const agent = navigator.userAgent
  const data = (navigator as Navigator & { userAgentData?: UserAgentData })
    .userAgentData
  if (/iPhone|iPad|iPod|Android/i.test(agent)) return 'phone'
  // iPadOS asks for the desktop site: a "Mac" with a touch screen.
  if (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1) return 'phone'
  const platform = data?.platform ?? agent
  if (/Win/i.test(platform)) return 'windows-x64'
  if (/Linux|X11|CrOS/i.test(platform)) return 'linux-x64'
  if (/Mac/i.test(platform)) {
    const hints = await data?.getHighEntropyValues?.(['architecture'])
    return hints?.architecture === 'x86' ? 'macos-x64' : 'macos-arm64'
  }
  return null
}
