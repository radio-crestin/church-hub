import type { TFunction } from 'i18next'

import type { MixState } from '../../types'

/** The taps where `src` 0-17 is an analog socket, not the channel strip. */
const SOCKET_TAPS = new Set(['AIN', 'AIN+M'])

const side = (index: number) => (index % 2 === 0 ? 'L' : 'R')

/** A strip's name after its number, when it has one: "Ch 3 · Kick". */
function named(label: string, name: string | undefined): string {
  return name ? `${label} · ${name}` : label
}

/**
 * An X Air out's or USB send's source (`/routing/…/src`) in words, read
 * through its tap: 0-15 the socket In N at AIN and the channel Ch N at the
 * strip taps, 16-17 the aux in or return, 18-25 FX 1-4 L/R, 26-31 Bus 1-6,
 * 32-35 FX send 1-4, 36-37 Main L/R, 38-55 the USB returns. The strips'
 * names come from the mix when it has them.
 */
export function routingSourceLabel(
  index: number,
  tap: string | undefined,
  mix: MixState | undefined,
  t: TFunction,
): string {
  const socket = tap !== undefined && SOCKET_TAPS.has(tap)
  const source = (key: string, params: Record<string, unknown> = {}) =>
    t(`routingFx.routing.source.${key}`, params)
  if (index <= 15) {
    const n = index + 1
    return socket
      ? source('socket', { n })
      : named(source('channel', { n }), mix?.channels[index]?.name)
  }
  if (index <= 17) {
    return source(socket ? 'auxIn' : 'auxReturn', { side: side(index) })
  }
  if (index <= 25) {
    const n = Math.floor((index - 18) / 2) + 1
    return source('fx', { n, side: side(index) })
  }
  if (index <= 31) {
    return named(source('bus', { n: index - 25 }), mix?.buses[index - 26]?.name)
  }
  if (index <= 35) return source('fxSend', { n: index - 31 })
  if (index <= 37) return source('main', { side: side(index) })
  return source('usb', { n: index - 37 })
}

/** The main and phones outs' sources (`/routing/main/01|02`): LR, the solo bus, the USB return pairs. */
export function mainOutSourceLabel(index: number, t: TFunction): string {
  if (index === 0) return t('routingFx.routing.source.mainLr')
  if (index === 1) return t('routingFx.routing.source.monitor')
  const first = (index - 2) * 2 + 1
  return t('routingFx.routing.source.usbPair', { a: first, b: first + 1 })
}

/** A tap point (`AIN`, `PREEQ+M`) in words. */
export function tapLabel(tap: string, t: TFunction): string {
  const muted = tap.endsWith('+M')
  const point = t(`routingFx.routing.tap.${tap.replace('+M', '')}`, {
    defaultValue: tap,
  })
  return muted ? t('routingFx.routing.tap.muted', { tap: point }) : point
}
