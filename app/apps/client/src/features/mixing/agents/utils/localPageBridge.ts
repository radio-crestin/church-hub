/** What a page and the app say to each other, by the request's number. */
export type FromLocalPage =
  | {
      step: 'request'
      id: number
      /** The page's own address asked for, whole. */
      url: string
      method: string
      headers: Array<[string, string]>
      body?: ArrayBuffer
    }
  | { step: 'cancel'; id: number }

export type ToLocalPage =
  | {
      step: 'head'
      id: number
      status: number
      headers: Array<[string, string]>
    }
  | { step: 'data'; id: number; data: Uint8Array }
  | { step: 'end'; id: number }
  | { step: 'failed'; id: number }

export const LOCAL_PAGE_MESSAGE = 'church-hub-local-page'

/**
 * Runs first in a page shown through a tunnel (readLocalPage): its fetch,
 * EventSource and pictures for its own program are asked of the app around
 * it (hooks/useLocalPageBridge.ts). Kept as text: it runs in the page, not here.
 */
export const LOCAL_PAGE_BRIDGE = `(() => {
  const base = document.baseURI
  const type = '${LOCAL_PAGE_MESSAGE}'
  const waiting = new Map()
  let lastId = 0
  const post = (message) => parent.postMessage({ type, ...message }, '*')
  addEventListener('message', (event) => {
    if (event.source !== parent || !event.data || event.data.type !== type) return
    const hear = waiting.get(event.data.id)
    if (hear) hear(event.data)
  })
  const outsideFetch = window.fetch.bind(window)
  window.fetch = async (input, init) => {
    const request = new Request(input, init)
    if (!request.url.startsWith(base)) return outsideFetch(input, init)
    const reads = request.method === 'GET' || request.method === 'HEAD'
    const body = reads ? undefined : await request.arrayBuffer()
    const id = ++lastId
    return new Promise((resolve, reject) => {
      let stream = null
      const over = (error) => {
        waiting.delete(id)
        if (!stream) return error && reject(error)
        if (error) stream.error(error)
        else stream.close()
      }
      waiting.set(id, (message) => {
        if (message.step === 'head') {
          const empty = [204, 205, 304].includes(message.status)
          const parts = new ReadableStream({
            start: (controller) => { stream = controller },
            cancel: () => { waiting.delete(id); post({ step: 'cancel', id }) },
          })
          resolve(new Response(empty ? null : parts, { status: message.status, headers: message.headers }))
        } else if (message.step === 'data') stream.enqueue(message.data)
        else over(message.step === 'failed' ? new TypeError('Failed to fetch') : null)
      })
      request.signal.addEventListener('abort', () => {
        if (!waiting.has(id)) return
        post({ step: 'cancel', id })
        over(request.signal.reason)
      })
      post({ step: 'request', id, url: request.url, method: request.method, headers: [...request.headers], body })
    })
  }

  const OutsideEventSource = window.EventSource
  class PageEventSource extends EventTarget {
    constructor(url) {
      super()
      this.url = new URL(url, base).href
      this.readyState = 0
      this.stop = new AbortController()
      this.lastEventId = ''
      this.follow()
    }
    tell(event) {
      this.dispatchEvent(event)
      const handler = this['on' + event.type]
      if (typeof handler === 'function') handler.call(this, event)
    }
    async follow() {
      while (this.readyState !== 2) {
        try {
          const headers = this.lastEventId ? { 'Last-Event-ID': this.lastEventId } : {}
          const response = await fetch(this.url, { headers, signal: this.stop.signal })
          if (response.status !== 200) this.readyState = 2
          else {
            this.readyState = 1
            this.tell(new Event('open'))
            await this.read(response.body.getReader())
          }
        } catch {}
        if (this.stop.signal.aborted) return
        if (this.readyState !== 2) this.readyState = 0
        this.tell(new Event('error'))
        await new Promise((resolve) => setTimeout(resolve, 3000))
      }
    }
    async read(reader) {
      const decoder = new TextDecoder()
      let text = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) return
        text = (text + decoder.decode(value, { stream: true })).replace(/\\r\\n?/g, '\\n')
        const blocks = text.split('\\n\\n')
        text = blocks.pop()
        for (const block of blocks) {
          let name = 'message'
          const data = []
          for (const line of block.split('\\n')) {
            const at = line.indexOf(':')
            const field = at < 0 ? line : line.slice(0, at)
            const said = at < 0 ? '' : line.slice(at + 1).replace(/^ /, '')
            if (field === 'event') name = said
            else if (field === 'data') data.push(said)
            else if (field === 'id') this.lastEventId = said
          }
          if (data.length) this.tell(new MessageEvent(name, { data: data.join('\\n'), lastEventId: this.lastEventId }))
        }
      }
    }
    close() {
      this.readyState = 2
      this.stop.abort()
    }
  }
  window.EventSource = function (url, options) {
    return new URL(url, base).href.startsWith(base)
      ? new PageEventSource(url)
      : new OutsideEventSource(url, options)
  }
  Object.assign(window.EventSource, { CONNECTING: 0, OPEN: 1, CLOSED: 2 })

  const show = async (media) => {
    const src = media.getAttribute('src')
    if (!src || !new URL(src, base).href.startsWith(base)) return
    const response = await fetch(src)
    if (!response.ok || media.getAttribute('src') !== src) return
    const shown = media.dataset.churchHubShown
    media.dataset.churchHubShown = media.src = URL.createObjectURL(await response.blob())
    if (shown) URL.revokeObjectURL(shown)
  }
  new MutationObserver((changes) => {
    for (const { type: change, target, addedNodes } of changes) {
      const changed = change === 'attributes' ? [target] : [...addedNodes]
      for (const node of changed) {
        if (node.nodeType !== 1) continue
        for (const media of [node, ...node.querySelectorAll('[src]')]) {
          if (media.matches('img, audio, video, source')) show(media)
        }
      }
    }
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] })
})()`
