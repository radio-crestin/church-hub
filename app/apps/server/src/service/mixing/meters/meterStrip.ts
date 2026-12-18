import { currentSession } from '../console/consoleConnection'

/** Whether a strip path names a strip of the connected console that has meters and the analyser (any but a DCA). */
export function isMeterStrip(stripId: unknown): stripId is string {
  if (typeof stripId !== 'string') return false
  const strips = currentSession()?.strips ?? []
  return strips.some((strip) => strip.id === stripId && strip.kind !== 'dca')
}
