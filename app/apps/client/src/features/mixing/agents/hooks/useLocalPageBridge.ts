import { type RefObject, useEffect } from 'react'

import { createLogger } from '~/utils/logger'
import {
  type FromLocalPage,
  LOCAL_PAGE_MESSAGE,
  type ToLocalPage,
} from '../utils/localPageBridge'

const logger = createLogger('mixing:local-page')

/**
 * The app's side of a local page shown through a tunnel: what the page asks
 * of its own program (under `placeIn`, where it takes itself to be) goes
 * over the tunnel to `base`, and comes back as it arrives. Nothing else of
 * Church Hub is under it.
 */
export function useLocalPageBridge(
  frame: RefObject<HTMLIFrameElement | null>,
  base: string,
  placeIn: string,
): void {
  useEffect(() => {
    const underWay = new Map<number, AbortController>()
    const post = (message: ToLocalPage) =>
      frame.current?.contentWindow?.postMessage(
        { type: LOCAL_PAGE_MESSAGE, ...message },
        '*',
      )

    const answer = async (
      asked: Extract<FromLocalPage, { step: 'request' }>,
    ) => {
      const { id, method, headers, body } = asked
      const abort = new AbortController()
      underWay.set(id, abort)
      try {
        // Resolved here: `..` in it never leads out of the page's own place.
        const url = new URL(asked.url).href
        if (!url.startsWith(placeIn)) {
          throw new Error('Not an address of the page')
        }
        const response = await fetch(base + url.slice(placeIn.length), {
          method,
          headers,
          body,
          signal: abort.signal,
        })
        post({
          step: 'head',
          id,
          status: response.status,
          headers: [...response.headers],
        })
        const reader = response.body?.getReader()
        for (
          let part = await reader?.read();
          part && !part.done;
          part = await reader?.read()
        ) {
          post({ step: 'data', id, data: part.value })
        }
        post({ step: 'end', id })
      } catch (error) {
        if (!abort.signal.aborted) logger.debug('A page got no answer', error)
        post({ step: 'failed', id })
      } finally {
        underWay.delete(id)
      }
    }

    const onMessage = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return
      const message = event.data as { type?: string } & FromLocalPage
      if (message?.type !== LOCAL_PAGE_MESSAGE) return
      if (message.step === 'request') void answer(message)
      else if (message.step === 'cancel') underWay.get(message.id)?.abort()
    }
    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('message', onMessage)
      for (const abort of underWay.values()) abort.abort()
    }
  }, [frame, base, placeIn])
}
