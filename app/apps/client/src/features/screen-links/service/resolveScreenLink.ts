import { createLogger } from '~/utils/logger'
import type { ScreenLinkTarget, ShortScreenLink } from './screenLinkUrl'

const logger = createLogger('screen-links')

const TIMEOUT_MS = 15_000

/** A target resolved before, kept for the link's life. */
interface Kept {
  token: string
  target: ScreenLinkTarget
  /** Epoch ms the link stops working. */
  expiresAt: number
}

/** What a short link resolved to: where to reach the screen, or why not. */
export type ResolvedScreenLink =
  | { kind: 'found'; target: ScreenLinkTarget }
  /** The service knows no such link: revoked, expired, or a bad one. */
  | { kind: 'refused' }
  /** The service can't be reached now. */
  | { kind: 'offline' }

const keyOf = (link: ShortScreenLink) =>
  `church-hub-screen-link:${link.slug}/${link.screenId}`

/** The target kept for this very link, while it stands. */
function keptTarget(link: ShortScreenLink): ScreenLinkTarget | null {
  const kept = JSON.parse(
    localStorage.getItem(keyOf(link)) ?? 'null',
  ) as Kept | null
  if (kept?.token !== link.token || kept.expiresAt <= Date.now()) return null
  return kept.target
}

/**
 * Where a short screen link's screen is reached: asked of the sync service
 * once (by the church's address, with the link's token), then kept for
 * the link's life, so a reload or a reconnect needs only the relay.
 */
export async function resolveScreenLink(
  link: ShortScreenLink,
): Promise<ResolvedScreenLink> {
  const kept = keptTarget(link)
  if (kept) return { kind: 'found', target: kept }
  let response: Response
  try {
    response = await fetch(
      `${link.serviceUrl}/sync/churches/by-slug/${encodeURIComponent(link.slug)}/screen-link`,
      {
        headers: { Authorization: `Bearer ${link.token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    )
  } catch (error) {
    logger.warn('The screen link could not be looked up', error)
    return { kind: 'offline' }
  }
  if (response.status === 401) return { kind: 'refused' }
  if (!response.ok) return { kind: 'offline' }
  const found = (await response.json()) as {
    screenId: number
    relayUrl: string
    room: string
    pcRoom: string | null
    expiresAt: number
  }
  const target: ScreenLinkTarget = {
    relay: found.relayUrl,
    room: found.room,
    pcRoom: found.pcRoom,
    token: link.token,
    screenId: found.screenId,
  }
  const keep: Kept = { token: link.token, target, expiresAt: found.expiresAt }
  localStorage.setItem(keyOf(link), JSON.stringify(keep))
  return { kind: 'found', target }
}
