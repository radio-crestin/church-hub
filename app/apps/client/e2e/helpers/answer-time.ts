import { type APIRequestContext, expect, type Page } from '@playwright/test'

/**
 * A phone's WebRTC offer, made in `page` (its peer kept open there, so the
 * computer's answer has someone to reach).
 */
export function makeOffer(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const pc = new RTCPeerConnection()
    pc.createDataChannel('probe')
    await pc.setLocalDescription(await pc.createOffer())
    await new Promise<void>((resolve) => {
      if (pc.iceGatheringState === 'complete') return resolve()
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') resolve()
      }
      setTimeout(resolve, 3000)
    })
    const held = window as unknown as { probePeers?: RTCPeerConnection[] }
    held.probePeers = [...(held.probePeers ?? []), pc]
    return pc.localDescription?.sdp ?? ''
  })
}

/**
 * Leaves `offer` in the room on `relay` as a phone does and returns the ms
 * until the computer's answer can be read there.
 */
export async function answerTime(
  request: APIRequestContext,
  relay: string,
  secret: string,
  offer: string,
): Promise<number> {
  const started = Date.now()
  const res = await request.post(`${relay}/signal/${secret}/offer`, {
    data: { offer },
  })
  expect(res.ok(), await res.text()).toBe(true)
  const { sessionId } = (await res.json()) as { sessionId: string }
  await expect
    .poll(
      async () => {
        const answer = await request.get(
          `${relay}/signal/${secret}/answer/${sessionId}`,
        )
        return (
          ((await answer.json()) as { answer?: string }).answer !== undefined
        )
      },
      { intervals: [25], timeout: 15_000 },
    )
    .toBe(true)
  return Date.now() - started
}
