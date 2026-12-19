// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// The mixer-wide "dash" trees X-Air Edit uses for its Setup, Recorder and Snapshot pages. Names come from X-Air
// Edit 1.8.0's strings; types and value order from read-only gets on an XR18 (firmware 1.25), which answers /-snap but
// not the /snap of Behringer's protocol PDF (firmware 1.11). These are leaves only:
// they stay out of getXairNodePaths(), because scenes, backups and restores use that list, and pushing -prefs back
// would change the mixer's network and clock settings. X-Air Edit's own -localprefs is not the mixer's state.
// Not answered by this XR18, so left out: -prefs/wlan/*, the -usb file browser. -prefs/lan/addr|mask|gateway answer
// with four ints, which the catalogue types cannot hold.
import type { ParameterMetadata } from '../../device/device-driver.js';
import { OFF_ON, pad2 } from '../x32/x32-constants.js';
import { SOLO_SWITCH_COUNT, soloSwitchDescription } from '../solo-switches.js';

type PM = ParameterMetadata;

function pm(address: string, description: string, type: PM['type'], extra: Partial<PM> = {}): PM {
  const section = address.split('/').filter(Boolean).slice(0, -1).join('/');
  return { address, description, type, section, ...extra };
}

const onOff: PM['type'] = { kind: 'enum', values: [...OFF_ON] };
const status = { readonly: true };

export const XAIR_SNAPSHOT_SLOTS = 64;
/** /-stat/solosw/01-54; which strip each solos is in src/drivers/solo-switches.ts. */
export const XAIR_SOLO_SWITCHES = SOLO_SWITCH_COUNT.xair;
/**
 * RTA sources by index (/-stat/rta/source), from X-Air Edit 1.8.0's strings. The XR18 answers 32 with the scene
 * token MON, which puts LR at 31.
 */
export const XAIR_RTA_SOURCES = [
  'Ch01', 'Ch02', 'Ch03', 'Ch04', 'Ch05', 'Ch06', 'Ch07', 'Ch08', 'Ch09', 'Ch10', 'Ch11', 'Ch12', 'Ch13', 'Ch14', 'Ch15', 'Ch16',
  'Aux', 'Fx1', 'Fx2', 'Fx3', 'Fx4', 'Bus1', 'Bus2', 'Bus3', 'Bus4', 'Bus5', 'Bus6', 'Send1', 'Send2', 'Send3', 'Send4', 'LR', 'MON',
] as const;
/** /-prefs/lan/mode, from Behringer's X Air OSC list (firmware 1.14). */
export const XAIR_LAN_MODES = ['STATIC', 'DHCP', 'DHCPS'] as const;
/** /-stat/keysolo 0-39: off, a channel's gate key (G), a channel's or a bus's compressor key (D, DB), the main's (DLR). */
export const XAIR_KEY_SOLO_SOURCES = [
  'OFF',
  ...Array.from({ length: 16 }, (_, i) => `G${pad2(i + 1)}`),
  ...Array.from({ length: 16 }, (_, i) => `D${pad2(i + 1)}`),
  ...Array.from({ length: 6 }, (_, i) => `DB${i + 1}`),
  'DLR',
] as const;
/** USB recorder transport, /-stat/tape/state (XR12 and XR16; the XR18 has no recorder). */
export const XAIR_TAPE_STATES = ['STOP', 'PPAUSE', 'PLAY', 'RPAUSE', 'REC', 'FF', 'REW'] as const;

export function buildXairGlobalParameters(): ParameterMetadata[] {
  const params: PM[] = [
    pm('/-prefs/name', 'Mixer name (network name)', { kind: 'string' }),
    pm('/-prefs/clockrate', 'Sample rate', { kind: 'enum', values: ['48K', '44K1'] }, { unit: 'Hz' }),
    pm('/-prefs/usbifcmode', 'USB audio interface channels', { kind: 'enum', values: ['18x18', '2x2'] }),
    pm('/-prefs/ponmute', 'Mute all outputs at power on', onOff),
    pm('/-prefs/hardmute', 'Mute groups mute hard (not just the sends)', onOff),
    pm('/-prefs/dcamute', 'DCA mutes follow the DCA groups', onOff),
    pm('/-prefs/playnext', 'USB player continues with the next file', onOff),
    pm('/-prefs/midiconfig', 'MIDI configuration', { kind: 'bitmap', bits: 7 }),
    pm('/-prefs/lan/mode', 'LAN address mode (applied by /-action/updnet)', { kind: 'enum', values: [...XAIR_LAN_MODES] }),
    pm('/-prefs/rta/det', 'RTA detector', { kind: 'enum', values: ['PEAK', 'RMS'] }),
    pm('/-prefs/rta/decay', 'RTA decay time', { kind: 'logf', min: 0.25, max: 16, steps: 19 }, { unit: 's' }),

    // What the RTA (/meters/4) measures: one strip, before or after its EQ. Reads on fw 1.25: source 32 (MON), pos 0.
    pm('/-stat/rta/source', 'RTA source', { kind: 'enum', values: [...XAIR_RTA_SOURCES] }),
    pm('/-stat/rta/pos', 'RTA tap: before or after the EQ', { kind: 'enum', values: ['PRE', 'POST'] }),
    pm('/-stat/solo', 'Any solo is on', onOff, status),
    pm('/-stat/keysolo', 'Key solo: the strip whose key the solo follows', { kind: 'enum', values: [...XAIR_KEY_SOLO_SOURCES] }, status),
    pm('/-stat/autosave', 'Mixer autosave', onOff, status),
    pm('/-stat/netmode', 'Network mode (0 LAN)', { kind: 'int', min: 0, max: 3 }, status),
    pm('/-stat/usbmounted', 'A USB stick is mounted', onOff, status),
    pm('/-stat/tape/state', 'USB recorder transport', { kind: 'enum', values: [...XAIR_TAPE_STATES] }),
    pm('/-stat/tape/file', 'USB recorder file', { kind: 'string' }, status),
    pm('/-stat/tape/etime', 'USB recorder elapsed time', { kind: 'int', min: -1000, max: 2147483647 }, status),
    pm('/-stat/tape/rtime', 'USB recorder remaining time', { kind: 'int', min: -1000, max: 2147483647 }, status),

    pm('/-snap/name', 'Name of the last loaded snapshot', { kind: 'string' }, status),
    pm('/-snap/index', 'Last loaded snapshot', { kind: 'int', min: 1, max: XAIR_SNAPSHOT_SLOTS }, status),
    pm('/-snap/load', 'Load a snapshot (1-64)', { kind: 'int', min: 1, max: XAIR_SNAPSHOT_SLOTS },
      { confirm: 'loading a snapshot replaces the live mix.' }),
    pm('/-snap/save', 'Save the live mix into a snapshot slot (1-64)', { kind: 'int', min: 1, max: XAIR_SNAPSHOT_SLOTS },
      { confirm: 'saving overwrites what is in that snapshot slot.' }),
    pm('/-snap/delete', 'Delete a snapshot slot (1-64)', { kind: 'int', min: 1, max: XAIR_SNAPSHOT_SLOTS },
      { confirm: 'deleting a snapshot cannot be undone.' }),

    pm('/-action/clearsolo', 'Clear every solo', { kind: 'int', min: 0, max: 1 }, { confirm: 'it is a console command.' }),
    pm('/-action/savestate', 'Save the console state now', { kind: 'int', min: 0, max: 1 }, { confirm: 'it is a console command.' }),
    pm('/-action/wlanscan', 'Scan for WLAN networks', { kind: 'int', min: 0, max: 1 }, { confirm: 'it is a console command.' }),
    pm('/-action/updnet', 'Apply the network settings', { kind: 'int', min: 0, max: 1 },
      { confirm: 'applying network settings can drop the connection to the mixer.' }),
    pm('/-action/setclock', 'Set the mixer clock (YYYYMMDDhhmmss)', { kind: 'string' }, { confirm: 'it is a console command.' }),
    pm('/-action/initall', 'Reset the whole console to factory settings', { kind: 'int', min: 0, max: 1 },
      { confirm: 'it resets the whole console, the live mix included.' }),
  ];

  for (let s = 1; s <= XAIR_SNAPSHOT_SLOTS; s++) {
    params.push(
      pm(`/-snap/${pad2(s)}/name`, `Snapshot ${s} name`, { kind: 'string' }),
      // One + or - per recall section: what loading this snapshot restores.
      pm(`/-snap/${pad2(s)}/scope`, `Snapshot ${s} recall scope`, { kind: 'string' }),
    );
  }
  for (let s = 1; s <= XAIR_SOLO_SWITCHES; s++) {
    params.push(pm(`/-stat/solosw/${pad2(s)}`, soloSwitchDescription('xair', s), onOff));
  }
  return params;
}
