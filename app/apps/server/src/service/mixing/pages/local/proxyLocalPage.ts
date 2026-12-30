import { isPageSecret } from './isPageSecret'
import { copyHeaders, REQUEST_DROPPED, RESPONSE_DROPPED } from './proxyHeaders'
import { portOwnedBy } from '../../../../utils/port/portOwnedBy'
import { mixingLogger } from '../../logger'
import { readPage } from '../readPages'
import { stopPageLive } from '../stopPageLive'

/**
 * Every answer is a document of no origin (CSP sandbox), even opened in a tab
 * of its own: it never shares Church Hub's address, so it can't read its
 * session or call its API as the person. Its own relative requests are
 * cross-origin, so they're allowed from anywhere: the secret is the key.
 */
const PAGE_HEADERS = {
  'Content-Security-Policy':
    'sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads',
  'Referrer-Policy': 'no-referrer',
  'Access-Control-Allow-Origin': '*',
}

const text = (status: number, body: string) =>
  new Response(body, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', ...PAGE_HEADERS },
  })

export interface LocalPageRequest {
  id: string
  secret: string
  /** The path under the page, with its leading slash, and the query: `/api/x?y=1`. */
  path: string
}

/**
 * One request to a page a program on this computer serves: passed to
 * http://127.0.0.1:<port> when the secret matches and the registered process
 * is still the one listening there (checked on every request, so a port
 * another program took since is never reached); the page is marked stopped
 * when it isn't. The page's prefix goes as X-Forwarded-Prefix.
 */
export async function proxyLocalPage(
  req: Request,
  target: LocalPageRequest,
): Promise<Response> {
  const page = readPage(target.id)
  const server = page?.live?.server
  if (!page || !server || !isPageSecret(page, target.secret)) {
    return text(404, 'No such page.')
  }
  const listening = await portOwnedBy(server.port, server.pid).catch(
    (error: unknown) => {
      mixingLogger.error('Could not check the program serving a page', {
        id: page.id,
        error: String(error),
      })
      return null
    },
  )
  if (listening === null) {
    return text(503, 'Could not check the program serving this page.')
  }
  if (!listening) {
    mixingLogger.info('A served page stopped: its program is gone', {
      id: page.id,
      port: server.port,
      pid: server.pid,
    })
    stopPageLive(page.id)
    return text(503, 'The program serving this page is not running.')
  }
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...PAGE_HEADERS,
        'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, PATCH, DELETE',
        'Access-Control-Allow-Headers':
          req.headers.get('Access-Control-Request-Headers') ?? '',
      },
    })
  }
  const headers = copyHeaders(req.headers, REQUEST_DROPPED)
  headers.set(
    'X-Forwarded-Prefix',
    `/api/mixing/pages/${page.id}/local/${target.secret}`,
  )
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
  try {
    const upstream = await fetch(
      `http://127.0.0.1:${server.port}${target.path}`,
      {
        method: req.method,
        headers,
        body: hasBody ? await req.arrayBuffer() : undefined,
        redirect: 'manual',
        signal: req.signal,
      },
    )
    const answer = copyHeaders(upstream.headers, RESPONSE_DROPPED)
    for (const [name, value] of Object.entries(PAGE_HEADERS)) {
      // The program's own CSP still holds too.
      if (name === 'Content-Security-Policy') answer.append(name, value)
      else answer.set(name, value)
    }
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: answer,
    })
  } catch (error) {
    mixingLogger.warn('A served page did not answer', {
      id: page.id,
      port: server.port,
      error: String(error),
    })
    return text(502, 'The program serving this page did not answer.')
  }
}
