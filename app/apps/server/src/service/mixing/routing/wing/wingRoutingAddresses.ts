import { pad2, pad3, wingPreampOf } from '@church-hub/mixer-osc'

import { PLAYBACK_CHANNELS, USB_CHANNELS } from '../usbChannels'

/** Where a WING says what an output carries or a channel takes: a group of sources, and the number in it. */
export interface WingConnection {
  group: string
  input: string
}

const channel = (ch: number) => `/ch/${pad2(ch)}/config`

/** The addresses of a WING's USB routing, as Church Hub names them. */
export const wingAddress = {
  send: (usb: number): WingConnection => ({
    group: `/routing/usb/${pad2(usb)}/grp`,
    input: `/routing/usb/${pad2(usb)}/in`,
  }),
  source: (ch: number): WingConnection => ({
    group: `${channel(ch)}/srcgrp`,
    input: `${channel(ch)}/srcin`,
  }),
  alternative: (ch: number): WingConnection => ({
    group: `${channel(ch)}/altgrp`,
    input: `${channel(ch)}/altin`,
  }),
  playsAlternative: (ch: number) => `${channel(ch)}/altsrc`,
  name: (ch: number) => `${channel(ch)}/name`,
}

const each = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

export function wingRoutingAddresses(): string[] {
  return [
    ...each(USB_CHANNELS.wing)
      .map(wingAddress.send)
      .flatMap(({ group, input }) => [group, input]),
    ...each(PLAYBACK_CHANNELS.wing).flatMap((ch) => [
      ...Object.values(wingAddress.source(ch)),
      ...Object.values(wingAddress.alternative(ch)),
      wingAddress.playsAlternative(ch),
      wingAddress.name(ch),
    ]),
  ]
}

/** Where a WING says that an input is one side of a stereo pair; null for a source it says nothing of. */
export function wingSourceModeAddress(
  group: string,
  input: number,
): string | null {
  const preamp = wingPreampOf(group, input)
  if (preamp !== null) return `/headamp/${pad3(preamp)}/srcmode`
  return group === 'AUX' ? `/routing/aux-in/${pad2(input)}/srcmode` : null
}

/** The channel whose source an address says; null for another address. */
export function wingChannelOf(address: string): number | null {
  const channel = /^\/ch\/(\d\d)\/config\/(?:src|alt)(?:grp|in)$/.exec(address)
  return channel ? Number(channel[1]) : null
}
