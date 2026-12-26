import type { Browser, CDPSession } from '@playwright/test'

import type { Api } from './api'
import { VIEWPORT } from './measured-window'
import { USAGE_DATA_ANSWER_KEY } from '../../src/features/analytics/services/usageDataAnswerKey'

export interface UnwatchedWindow {
  cdp: Pick<CDPSession, 'send'>
  /** Runs `fn`, which uses nothing from outside itself, in the window. */
  evaluate<A, R>(fn: (args: A) => R | Promise<R>, args: A): Promise<R>
}

/**
 * Windows Playwright doesn't listen to, for measuring memory over time: it
 * asks Chromium to keep every answer a page of its own ever got (about 1 MB a
 * screen), which looks like the app leaking. In a browser context of their
 * own, which Playwright leaves alone, signed in to the app.
 */
export async function unwatchedWindows(browser: Browser, api: Api) {
  const browserCdp = await browser.newBrowserCDPSession()
  const { browserContextId } = await browserCdp.send(
    'Target.createBrowserContext',
  )
  await browserCdp.send('Storage.setCookies', {
    browserContextId,
    cookies: api.cookies.map(({ name, value, url }) => ({ name, value, url })),
  })

  return async (path: string): Promise<UnwatchedWindow> => {
    const { targetId } = await browserCdp.send('Target.createTarget', {
      url: 'about:blank',
      browserContextId,
      newWindow: true,
      ...VIEWPORT,
    })
    const cdp = await sessionOf(browser, targetId)
    await cdp.send('Performance.enable')
    await cdp.send('Page.enable')
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem(${JSON.stringify(USAGE_DATA_ANSWER_KEY)}, 'declined')`,
    })
    const { errorText } = await cdp.send('Page.navigate', {
      url: new URL(path, api.url).href,
    })
    if (errorText) throw new Error(`${path} didn't load: ${errorText}`)
    return {
      cdp,
      evaluate: async (fn, args) => {
        const { result, exceptionDetails } = await cdp.send(
          'Runtime.evaluate',
          {
            expression: `(${fn})(${JSON.stringify(args)})`,
            awaitPromise: true,
            returnByValue: true,
          },
        )
        if (exceptionDetails)
          throw new Error(
            exceptionDetails.exception?.description ?? exceptionDetails.text,
          )
        return result.value
      },
    }
  }
}

/** Playwright opens sessions only on its own pages: this one goes through the browser's. */
async function sessionOf(browser: Browser, targetId: string) {
  const browserCdp = await browser.newBrowserCDPSession()
  const { sessionId } = await browserCdp.send('Target.attachToTarget', {
    targetId,
  })
  const waiting = new Map<number, PromiseWithResolvers<unknown>>()
  browserCdp.on('Target.receivedMessageFromTarget', (event) => {
    if (event.sessionId !== sessionId) return
    const { id, result, error } = JSON.parse(event.message)
    if (error) waiting.get(id)?.reject(new Error(error.message))
    else waiting.get(id)?.resolve(result)
    waiting.delete(id)
  })
  let lastId = 0
  const send = async (method: string, params: object = {}) => {
    const id = ++lastId
    const answer = Promise.withResolvers<unknown>()
    waiting.set(id, answer)
    await browserCdp.send('Target.sendMessageToTarget', {
      sessionId,
      message: JSON.stringify({ id, method, params }),
    })
    return answer.promise
  }
  return { send } as Pick<CDPSession, 'send'>
}
