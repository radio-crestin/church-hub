// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
export const XAIR_PORT = 10024;

export const XAIR_TOPOLOGY = {
  channels: 16,
  fxReturns: 4,
  buses: 6,
  dcaGroups: 4,
  fxSlots: 4,
  fxSends: 4,
  muteGroups: 4,
  eqBands: 4,
  busEqBands: 6,
  mainEqBands: 6,
} as const;

/**
 * Where a USB send (or an aux out, an Ultranet out) taps its source (`/routing/usb/NN/pos`). What `src` 0-17
 * selects depends on it:
 * - AIN, AIN+M: the analog **socket** (`src` 0-15 = In 1-16, 16-17 the aux in L/R), before the channel patch and
 *   the USB return switch. Verified on an XR18 (firmware 1.26): `src` 10 at AIN = In 11, `src` 13 at AIN = In 14,
 *   whichever channel takes them.
 * - IN, PREEQ, POSTEQ, PRE, POST (and +M): the channel **strip** Ch 1-16 (16-17 the aux return) at that point, so
 *   after its input patch (insrc) and, from IN on, after its USB return switch (it carries the USB return while
 *   the channel plays one).
 * - `src` 18-37 (FX returns, buses, FX sends, Main L/R) are mixes, taken after their fader whatever the tap.
 * "+M" goes silent while the channel (strip `src`) is muted. To verify on the XR18: the aux in at AIN, the mixes at
 * taps other than POST, and whose mute AIN+M follows on a patch that isn't 1:1.
 */
export const XAIR_USB_TAPS = ['AIN', 'AIN+M', 'IN', 'IN+M', 'PREEQ', 'PREEQ+M', 'POSTEQ', 'POSTEQ+M', 'PRE', 'PRE+M', 'POST'] as const;

/** True for the taps where `src` 0-17 is an analog socket (AIN, AIN+M); false for the channel strip taps. */
export function xairTapIsSocket(pos: string | number | undefined): boolean {
  const tap = typeof pos === 'number' ? XAIR_USB_TAPS[pos] : pos;
  return tap === 'AIN' || tap === 'AIN+M';
}

/** An X-Air enum read as its token ("In09", "U12") or its index (8, 11): the index. Undefined when neither. */
export function xairEnumIndex(value: string | number | undefined, values: readonly string[]): number | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value === 'string' && values.includes(value)) return values.indexOf(value);
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n < values.length ? n : undefined;
}

/** The X-Air input patch: channel 1-16 → its /ch/NN/config/insrc index (0-15 In 1-16, 16-17 aux in L/R, 18 off). */
export type XairPatch = ReadonlyMap<number, number | undefined>;

/** The channels that take socket `src` (0-15 In 1-16, 16-17 aux in L/R) through the patch. */
export function xairChannelsOnSocket(patch: XairPatch, src: number): number[] {
  return [...patch].filter(([, index]) => index === src).map(([channel]) => channel).sort((a, b) => a - b);
}

/**
 * A USB send (aux out, P16 out) source in words, read through its tap (`pos`, XAIR_USB_TAPS): `src` 0-15 is the
 * socket `In N` at AIN and the strip `Ch N` at the channel taps, never `Ch N` for a socket. With the patch, a
 * socket names the channels that take it ("In 14 → Ch 11", "In 11 (no channel takes it)"). 16-17 Aux L/R,
 * 18-25 FX 1-4 L/R, 26-31 Bus 1-6, 32-35 Send 1-4, 36-37 Main L/R. Without a tap, 0-17 can't be told apart: "Ch/In N".
 */
export function xairUsbSourceLabel(index: number, pos?: string | number, patch?: XairPatch): string {
  if (index <= 17) {
    const socket = pos !== undefined && xairTapIsSocket(pos);
    if (pos === undefined) return index <= 15 ? `Ch/In ${index + 1}` : `Aux ${index === 16 ? 'L' : 'R'}`;
    if (!socket) return index <= 15 ? `Ch ${index + 1}` : `Aux return ${index === 16 ? 'L' : 'R'}`;
    const name = index <= 15 ? `In ${index + 1}` : `Aux in ${index === 16 ? 'L' : 'R'}`;
    if (!patch || ![...patch.values()].some((v) => v !== undefined)) return name;
    const channels = xairChannelsOnSocket(patch, index);
    if (channels.length) return `${name} → ${channels.map((c) => `Ch ${c}`).join(', ')}`;
    return index <= 15 ? `${name} (no channel takes it)` : name;
  }
  if (index <= 25) return `FX ${Math.floor((index - 18) / 2) + 1}${index % 2 === 0 ? 'L' : 'R'}`;
  if (index <= 31) return `Bus ${index - 25}`;
  if (index <= 35) return `FX send ${index - 31}`;
  if (index <= 37) return `Main ${index === 36 ? 'L' : 'R'}`;
  return `Source ${index}`;
}

// Enum tokens as the mixer writes them in /node answers and scenes (X-Air Edit 1.8 uses the same tables).
const range = (prefix: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${String(from + i).padStart(2, '0')}`);
const usbPairs = Array.from({ length: 9 }, (_, i) => `U${String(2 * i + 1).padStart(2, '0')}${String(2 * i + 2).padStart(2, '0')}`);

/**
 * What scenes write for an output or USB send source (/routing/aux|p16|usb/NN/src), by index: Ch 1-16, Aux L/R,
 * FX 1-4 L/R, Bus 1-6, Send 1-4, Main L/R, USB 1-18 (USB sends stop at Main R). Ch/Bus/L/R/U are in X-Air Edit's
 * scenes; the Aux and FX spellings come from X-Air Edit 1.8.0's strings.
 */
export const XAIR_ROUTING_SOURCE_TOKENS = [
  ...range('Ch', 1, 16), 'AuxL', 'AuxR', 'Fx1L', 'Fx1R', 'Fx2L', 'Fx2R', 'Fx3L', 'Fx3R', 'Fx4L', 'Fx4R',
  'Bus1', 'Bus2', 'Bus3', 'Bus4', 'Bus5', 'Bus6', 'Send1', 'Send2', 'Send3', 'Send4', 'L', 'R', ...range('U', 1, 18),
];

/** /ch/NN/config/insrc: the socket a channel takes. L/R = the aux in. */
export const XAIR_INSRC_VALUES = [...range('In', 1, 16), 'L', 'R', 'OFF'];
/** /ch/NN/config/rtnsrc: the USB return a channel plays when rtnsw is on. */
export const XAIR_CH_RTNSRC_VALUES = range('U', 1, 18);
/** /rtn/…/config/rtnsrc: the USB return pair an aux or FX return plays. */
export const XAIR_RTN_RTNSRC_VALUES = usbPairs;
/** Gate and dynamics key source. */
export const XAIR_KEYSRC_VALUES = ['SELF', ...range('Ch', 1, 16), ...range('Bus', 1, 6).map((b) => b.replace('Bus0', 'Bus'))];
/** Insert slot on channels and buses (A/B = the two sides of a stereo FX). */
export const XAIR_INSERT_SEL_VALUES = ['OFF', ...[1, 2, 3, 4].flatMap((f) => [`Fx${f}A`, `Fx${f}B`])];
/** The insert slot's leaf on an X Air strip; the X32 names it `insert/sel`. */
export const XAIR_INSERT_SLOT = 'insert/fxslot';
/** Insert slot on the main LR. */
export const XAIR_LR_INSERT_SEL_VALUES = ['OFF', 'Fx1', 'Fx2', 'Fx3', 'Fx4'];
/** Where a channel's bus or FX send taps it (/ch/NN/mix/NN/tap). */
export const XAIR_SEND_TAPS = ['IN', 'PREEQ', 'POSTEQ', 'PRE', 'POST', 'GRP'] as const;
/** Bus and main EQ mode. */
export const XAIR_EQ_MODES = ['PEQ', 'GEQ', 'TEQ'];
/** Graphic EQ bands (/bus/N/geq/<band>, /lr/geq/<band>), in .scn order. */
export const XAIR_GEQ_BANDS = ['20', '25', '31.5', '40', '50', '63', '80', '100', '125', '160', '200', '250', '315', '400', '500',
  '630', '800', '1k', '1k25', '1k6', '2k', '2k5', '3k15', '4k', '5k', '6k3', '8k', '10k', '12k5', '16k', '20k'];
/** Solo bus source (/config/solo/source). */
export const XAIR_SOLO_SOURCES = ['OFF', 'LR', 'LRPFL', 'LRAFL', 'AUX', 'U1718', 'Bus1', 'Bus2', 'Bus3', 'Bus4', 'Bus5', 'Bus6', 'Bus12', 'Bus34', 'Bus56'];
/** Main and phones out source (/routing/main/01 = Main out, 02 = Phones): 0 LR, 1 MON, 2-10 USB pairs. */
export const XAIR_MAIN_OUT_SOURCES = ['LR', 'MON', ...usbPairs];
