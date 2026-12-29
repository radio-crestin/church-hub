import { WEB_PAGE_KEYS, type WebPageInput, type WebPageKey } from './types'

const MAX_TEXT = 2_000
/** A wheel's turn, in the page's pixels: more in one event is no wheel. */
const MAX_WHEEL = 4_000

const part = (value: unknown) =>
  typeof value === 'number' && value >= 0 && value <= 1 ? value : null
const turn = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(-MAX_WHEEL, Math.min(MAX_WHEEL, value))
    : 0

/** What someone did on the preview, or null when it is none of what may be done. */
export function parseWebPageInput(message: string): WebPageInput | null {
  let value: Record<string, unknown>
  try {
    value = JSON.parse(message)
  } catch {
    return null
  }
  if (!value || typeof value !== 'object') return null
  if (value.kind === 'text') {
    if (typeof value.text !== 'string' || !value.text) return null
    return { kind: 'text', text: value.text.slice(0, MAX_TEXT) }
  }
  if (value.kind === 'key') {
    if (!WEB_PAGE_KEYS.includes(value.key as WebPageKey)) return null
    return {
      kind: 'key',
      key: value.key as WebPageKey,
      shift: value.shift === true,
      command: value.command === true,
    }
  }
  const x = part(value.x)
  const y = part(value.y)
  if (x === null || y === null) return null
  switch (value.kind) {
    case 'move':
      return { kind: 'move', x, y }
    case 'down':
    case 'up': {
      const clicks = Math.max(1, Math.min(3, Number(value.clicks) || 1))
      return { kind: value.kind, x, y, clicks }
    }
    case 'wheel':
      return { kind: 'wheel', x, y, dx: turn(value.dx), dy: turn(value.dy) }
    default:
      return null
  }
}
