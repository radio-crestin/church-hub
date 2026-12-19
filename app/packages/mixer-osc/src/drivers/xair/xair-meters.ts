// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { MeterBankDef } from '../x32/x32-meters.js';
import { pad2 } from '../x32/x32-constants.js';

function chLabels(prefix: string, count: number, padFn: (n: number) => string, category?: string): Array<{ label: string; category: string }> {
  const cat = category ?? (prefix.split('/')[0] || prefix);
  return Array.from({ length: count }, (_, i) => ({
    label: `${prefix}/${padFn(i + 1)}`,
    category: cat,
  }));
}

const nopad = (n: number) => String(n);

/**
 * XR18 meter bank definitions.
 *
 * X-Air uses /meters/1 as the primary meter bank (40 int16 values):
 *   ch 1-16 (input), the aux return and FX returns 1-4 as stereo L/R pairs (aux first), bus 1-6,
 *   fx send 1-4, main L/R (post-fader), monitor L/R. Checked on an XR18 (fw 1.25): each FX send's
 *   level shows up on the return pair after the aux, and main L/R read the same.
 *
 * Subscribed as X AIR Edit does (drivers/shared/monitor.ts):
 *   `/batchsubscribe ,ssiii "meters/1" "/meters/1" 0 0 1`, a bank every 50 ms, answered as `meters/1` (no slash)
 *   renewed by `/renew ,s "meters/1"` every 2 s, subscribed afresh every 10 s, `/unsubscribe ,s "meters/1"` to stop
 *   keepalive via `/xremotenfb` every 2 s
 */
export function getXairMeterBanks(): MeterBankDef[] {
  return [
    {
      address: '/meters/1',
      name: 'all_levels',
      channels: [
        // 1-16: channel input levels
        ...chLabels('ch', 16, pad2, 'input'),
        // 17-26: aux return, then FX returns 1-4, each L/R
        ...['rtn/aux', 'rtn/1', 'rtn/2', 'rtn/3', 'rtn/4'].flatMap((rtn) => [
          { label: `${rtn}/L`, category: 'input' },
          { label: `${rtn}/R`, category: 'input' },
        ]),
        // 27-32: bus 1-6
        ...chLabels('bus', 6, nopad, 'bus'),
        // 33-36: fx send 1-4
        ...chLabels('fxsend', 4, nopad, 'bus'),
        // 37-38: main L/R post-fader
        { label: 'lr/L', category: 'main' },
        { label: 'lr/R', category: 'main' },
        // 39-40: monitor L/R
        { label: 'mon/L', category: 'main_out' },
        { label: 'mon/R', category: 'main_out' },
      ],
    },
    {
      address: '/meters/6',
      name: 'gate_comp_gr',
      channels: [
        // 0-15: channel gate gain reduction
        ...chLabels('gate/ch', 16, pad2, 'gate'),
        // 16-31: channel compressor gain reduction
        ...chLabels('comp/ch', 16, pad2, 'compressor'),
        // 32-37: bus compressor gain reduction
        ...chLabels('comp/bus', 6, nopad, 'compressor'),
        // 38: main compressor gain reduction
        { label: 'comp/lr', category: 'compressor' },
      ],
    },
  ];
}

/** Labels `<prefix>/L` and `<prefix>/R` in one category. */
const pair = (prefix: string, category: string) => [
  { label: `${prefix}/L`, category },
  { label: `${prefix}/R`, category },
];

/**
 * The X-Air's other meter banks, streamed only while someone watches them, as Behringer's "X AIR Mixer OSC Document"
 * (fw 1.11) lists them; each value is a signed int16 in 1/256 dB, like /meters/1. Their labels never fall in the
 * strips' level categories (input, bus, main), so they stay apart from the strip meters.
 * - /meters/2 (36) ALL INPUTS: 16 mic (the sockets In 1-16), 2 aux (Aux in L/R), 18 USB returns.
 * - /meters/3 (56) FX METERS: per effect 1-4, 2 inputs, 10 "fx return" values (not described: read, not shown), 2 outputs.
 * - /meters/5 (44) ALL OUTPUTS: 6 aux outs, main L/R, 16 Ultranet (P16), 18 USB sends, phones L/R.
 * - /meters/7 (16) AUTOMIX GAINS: what the automixer does to channels 1-16.
 * - /meters/8 (4) DCAS: DCA 1-4.
 * Left out: /meters/0 (one channel's eight meters, which /meters/1 and /6 already cover) and /meters/9 (the
 * XR12/XR16 recorder).
 */
export function getXairConsoleMeterBanks(): MeterBankDef[] {
  return [
    {
      address: '/meters/2',
      name: 'inputs',
      channels: [
        ...chLabels('in', 16, pad2, 'console_in'),
        ...pair('in/aux', 'console_in'),
        ...chLabels('usbin', 18, pad2, 'console_in'),
      ],
    },
    {
      address: '/meters/3',
      name: 'fx',
      channels: [1, 2, 3, 4].flatMap((fx) => [
        ...pair(`fx/${fx}/in`, 'console_fx'),
        ...chLabels(`fx/${fx}/rtn`, 10, nopad, 'console_fx_internal'),
        ...pair(`fx/${fx}/out`, 'console_fx'),
      ]),
    },
    {
      address: '/meters/5',
      name: 'outputs',
      channels: [
        ...chLabels('out/aux', 6, nopad, 'console_out'),
        ...pair('out/lr', 'console_out'),
        ...chLabels('out/p16', 16, pad2, 'console_out'),
        ...chLabels('out/usb', 18, pad2, 'console_out'),
        ...pair('out/phones', 'console_out'),
      ],
    },
    { address: '/meters/7', name: 'automix', channels: chLabels('automix', 16, pad2, 'console_automix') },
    { address: '/meters/8', name: 'dca', channels: chLabels('dca', 4, nopad, 'console_dca') },
  ];
}

export function getXairMeterAddresses(): string[] {
  return getXairMeterBanks().map((b) => b.address);
}
