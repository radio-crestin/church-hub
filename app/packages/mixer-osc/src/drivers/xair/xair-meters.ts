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

export function getXairMeterAddresses(): string[] {
  return getXairMeterBanks().map((b) => b.address);
}
