import { randomBytes, randomUUID } from 'node:crypto'

import { directViewerCount } from './directViewers'
import { publishSharedScreens } from './publishSharedScreens'
import { relayViewers } from './relayClient'
import { sharedScreenChannel } from './sharedScreenChannel'
import {
  addSharedScreen,
  markRevoked,
  readSharedScreens,
} from './sharedScreenStore'
import { sharedScreenUrl } from './sharedScreenUrl'
import type { SharedScreen, SharedScreenInfo } from './types'
import { getScreenById } from '../presentation'

export interface ShareScreenInput {
  screenId: number
  /** Hours until the link stops working; null: until revoked. */
  expiresInHours: number | null
  followHidden: boolean
}

/** A share as listed: its link and who watches, never its key. */
async function describe(share: SharedScreen): Promise<SharedScreenInfo> {
  const channel = sharedScreenChannel(share)
  const relay = await relayViewers(share.publishKey, channel)
  const { publishKey: _, ...rest } = share
  return {
    ...rest,
    url: await sharedScreenUrl(share),
    viewers: (relay ?? 0) + directViewerCount(channel),
  }
}

/** Shares a screen by a new link; null when there is no such screen. */
export async function shareScreen(
  input: ShareScreenInput,
): Promise<SharedScreenInfo | null> {
  if (!getScreenById(input.screenId)) return null
  const createdAt = Date.now()
  const share: SharedScreen = {
    id: randomUUID(),
    screenId: input.screenId,
    publishKey: randomBytes(32).toString('base64url'),
    channelVersion: 2,
    createdAt,
    expiresAt:
      input.expiresInHours === null
        ? null
        : createdAt + input.expiresInHours * 60 * 60 * 1000,
    followHidden: input.followHidden,
  }
  addSharedScreen(share)
  publishSharedScreens()
  return { ...(await describe(share)), viewers: 0 }
}

/** The links that stand, a screen's or all, newest first. */
export async function listSharedScreens(
  screenId?: number,
): Promise<SharedScreenInfo[]> {
  const shares = readSharedScreens()
    .filter((share) => screenId === undefined || share.screenId === screenId)
    .sort((a, b) => b.createdAt - a.createdAt)
  return Promise.all(shares.map(describe))
}

/**
 * Revokes a link: its viewers are cut within seconds (the relay tells them
 * at once; if it is away, at the next try). False when there is none.
 */
export function unshareScreen(id: string): boolean {
  if (!markRevoked(id)) return false
  publishSharedScreens()
  return true
}
