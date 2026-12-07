import { WEB_APP_API_ORIGIN } from '~/config'
import type { ViewerFrame } from './toFrame'

let frame: ViewerFrame | null = null
let installed = false

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

/** The few reads the screen's drawing makes, answered from the frame. */
function answer(url: URL, method: string): Response {
  if (method !== 'GET' || !frame) {
    return json({ error: 'A shared screen is watched, not controlled' }, 403)
  }
  if (url.pathname === '/api/presentation/state') {
    return json({ data: frame.presentation })
  }
  if (url.pathname === '/api/presentation/highlights') {
    return json({ data: frame.presentation.slideHighlights ?? [] })
  }
  const template = url.pathname.match(/^\/api\/slide-templates\/(\d+)$/)
  if (template) {
    const found = frame.templates.find((t) => t.id === Number(template[1]))
    return found ? json({ data: found }) : json({ error: 'Not shared' }, 404)
  }
  return json({ error: 'A shared screen is watched, not controlled' }, 403)
}

/**
 * A viewer has no church server: the screen's drawing hooks still poll it
 * now and then (presentation state, templates), so the page's address for
 * it answers them from the newest frame, and refuses anything else. The
 * frames themselves reach the hooks at once (SharedScreenViewer).
 */
export function answerFromFrame(next: ViewerFrame) {
  frame = next
  if (installed) return
  installed = true
  const originalFetch = window.fetch.bind(window)
  window.fetch = Object.assign(
    (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init)
      const url = new URL(request.url)
      if (url.origin !== WEB_APP_API_ORIGIN) return originalFetch(input, init)
      return Promise.resolve(answer(url, request.method))
    },
    { preconnect: () => {} },
  )
}
