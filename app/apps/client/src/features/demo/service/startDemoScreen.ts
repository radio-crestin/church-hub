import { connectToServerIn, type OpenerServer } from '~/features/browser-server'
import { connectDemoApp } from './connectDemoApp'
import { demoApi } from './demoApi'
import { demoServerHosts, reloadWhenDemoRestarts } from './demoMessages'
import { openDemoAt } from './demoRoute'

/** How long a window running the demo takes to answer, and to ask again. */
const ANSWER_MS = 300
const RETRY_MS = 500

/** The demo's server, once a window beside this one runs it. */
async function findDemoServer(): Promise<OpenerServer> {
  for (;;) {
    for (const host of demoServerHosts()) {
      const server = await connectToServerIn(host, ANSWER_MS)
      if (server) return server
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
  }
}

/** `?screen=<id>`, else the demo's main screen (the projector). */
async function demoScreenId(): Promise<number> {
  const asked = Number(
    new URLSearchParams(window.location.search).get('screen'),
  )
  if (asked > 0) return asked
  const screens = await demoApi<{ id: number; type: string }[]>('/api/screens')
  const screen = screens.find((s) => s.type === 'primary') ?? screens[0]
  if (!screen) throw new Error('Demo: no screen')
  return screen.id
}

/**
 * `/demo/screen`: what the demo projects, as the app's own screen page. It
 * runs no server: it uses the demo's, found in a frame beside it on the
 * page embedding both (or in the demo window that opened it), and connects
 * again when that demo starts anew (reset). Black until the demo is up.
 */
export async function startDemoScreen(): Promise<void> {
  const server = await findDemoServer()
  reloadWhenDemoRestarts()
  connectDemoApp(server)
  openDemoAt(`/screen/${await demoScreenId()}`)
  await import('~/router')
}
