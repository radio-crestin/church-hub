import type { Bindings } from '../types'
import { MAX_PENDING_OFFERS } from './constants'

export interface PendingOffer {
  sessionId: string
  offer: string
}

/** The room's pending offers, each taken: deleted as it is read. */
export async function takeOffers(
  env: Bindings,
  secret: string,
): Promise<PendingOffer[]> {
  const pendingKey = `pending:${secret}`
  const existing = await env.SIGNALING_KV.get(pendingKey)
  if (!existing) return []

  const pendingList: string[] = JSON.parse(existing)
  const offers: PendingOffer[] = []
  for (const sessionId of pendingList.slice(0, MAX_PENDING_OFFERS)) {
    const offerKey = `offer:${secret}:${sessionId}`
    const data = await env.SIGNALING_KV.get(offerKey)
    if (!data) continue
    offers.push({ sessionId, offer: JSON.parse(data).offer })
    await env.SIGNALING_KV.delete(offerKey)
  }
  await env.SIGNALING_KV.delete(pendingKey)
  return offers
}
