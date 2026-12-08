/**
 * What only the tab running this browser's server can do (it hosts the
 * church's screen links, say), asked by the browser's other tabs of the
 * same database: the one running it answers.
 */

type Handler = () => unknown

const handlers = new Map<string, Handler>()
let asker: ((kind: string) => Promise<unknown>) | null = null

/** The tab running the server does `kind` when a tab asks (askServerTab). */
export function answerForTabs(kind: string, handler: Handler): void {
  handlers.set(kind, handler)
}

/** Does `kind` here: this tab runs the server. */
export async function answerHere(kind: string): Promise<unknown> {
  const handler = handlers.get(kind)
  if (!handler) throw new Error(`Nothing here answers ${kind}`)
  return handler()
}

/** Set as the page's server starts: how it reaches the tab running it. */
export function setServerTabAsker(ask: (kind: string) => Promise<unknown>) {
  asker = ask
}

/** Has the tab running this page's server do `kind` (this one, if it runs it). */
export function askServerTab<T>(kind: string): Promise<T> {
  if (!asker) return Promise.reject(new Error('No server runs in this browser'))
  return asker(kind) as Promise<T>
}
