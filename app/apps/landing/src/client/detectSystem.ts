import type { Arch, Os, VisitorSystem } from '../release/chooseInstaller'

interface HighEntropyValues {
  architecture?: string
  bitness?: string
}

/** Client hints: Chromium browsers only (Chrome, Edge, Opera). */
interface UserAgentData {
  platform?: string
  getHighEntropyValues?: (hints: string[]) => Promise<HighEntropyValues>
}

function osOf(platform: string): Os | null {
  if (/Win/i.test(platform)) return 'windows'
  if (/Mac/i.test(platform)) return 'macos'
  if (/Linux|X11|CrOS|Chrome OS/i.test(platform)) return 'linux'
  return null
}

/** `arm` or `x86` from client hints; else what the agent string says. */
async function archOf(
  data: UserAgentData | undefined,
  agent: string,
): Promise<Arch> {
  const hints = await data
    ?.getHighEntropyValues?.(['architecture', 'bitness'])
    .catch(() => undefined)
  if (hints?.architecture === 'arm') return 'arm64'
  if (hints?.architecture === 'x86') return 'x64'
  if (/aarch64|arm64/i.test(agent)) return 'arm64'
  // An Intel Mac and an Apple Silicon one both say "Intel Mac OS X".
  if (/Win64|x86_64|x64|amd64/i.test(agent)) return 'x64'
  return 'unknown'
}

/** The visitor's system and chip, as far as the browser tells; unknown is null. */
export async function detectSystem(): Promise<VisitorSystem | null> {
  const agent = navigator.userAgent
  const data = (navigator as Navigator & { userAgentData?: UserAgentData })
    .userAgentData
  if (/iPhone|iPad|iPod|Android/i.test(agent)) return { os: 'phone' }
  // iPadOS asks for the desktop site: a "Mac" with a touch screen.
  if (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1) {
    return { os: 'phone' }
  }
  const os = osOf(data?.platform || agent)
  if (!os) return null
  return { os, arch: await archOf(data, agent) }
}
