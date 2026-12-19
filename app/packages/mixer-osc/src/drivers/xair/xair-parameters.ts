// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// Checked against an XR18 (firmware 1.25): every address here answers, and each node's fields are in the
// order the mixer's /node answers and X-Air Edit's scenes give them (the scene code maps fields by position).
import type { ParameterMetadata } from '../../device/device-driver.js';
import {
  COLOR_VALUES, GATE_MODE_VALUES, DYN_MODE_VALUES, DYN_DET_VALUES,
  DYN_ENV_VALUES, DYN_RATIO_VALUES, EQ_TYPE_VALUES, MAIN_EQ_TYPE_VALUES,
  GATE_FILTER_TYPE_VALUES, FX_TYPE_VALUES, OFF_ON, pad2,
} from '../x32/x32-constants.js';
import {
  XAIR_CH_RTNSRC_VALUES, XAIR_EQ_MODES, XAIR_GEQ_BANDS, XAIR_INSERT_SEL_VALUES, XAIR_INSERT_SLOT, XAIR_INSRC_VALUES, XAIR_KEYSRC_VALUES,
  XAIR_LR_INSERT_SEL_VALUES, XAIR_MAIN_OUT_SOURCES, XAIR_ROUTING_SOURCE_TOKENS, XAIR_RTN_RTNSRC_VALUES, XAIR_SEND_TAPS, XAIR_SOLO_SOURCES,
  XAIR_TOPOLOGY, XAIR_USB_TAPS,
} from './xair-constants.js';
import { buildXairGlobalParameters } from './xair-globals.js';

type PM = ParameterMetadata;

function pm(address: string, description: string, type: PM['type'], unit?: string): PM {
  const parts = address.split('/').filter(Boolean);
  const section = parts.slice(0, -1).join('/');
  return { address, description, type, unit, section };
}

const enumOf = (values: readonly string[]): PM['type'] => ({ kind: 'enum', values: [...values] });
const onOff = enumOf(OFF_ON);

/** name, color: X-Air strips have no icon. */
function buildConfigParams(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/config/name`, `${label} name`, { kind: 'string' }),
    // Scenes write X-Air colours as their number (6), OSC and the API as a name (CY).
    pm(`${prefix}/config/color`, `${label} color`, { kind: 'enum', values: [...COLOR_VALUES], scnIndex: true }),
  ];
}

/** Channel preamp: the USB return (trim, switch) comes first; X-Air has no digital trim on a channel. */
function buildPreampParams(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/preamp/rtntrim`, `${label} USB return trim`, { kind: 'linf', min: -18, max: 18, step: 0.25 }, 'dB'),
    pm(`${prefix}/preamp/rtnsw`, `${label} plays its USB return instead of its input`, onOff),
    pm(`${prefix}/preamp/invert`, `${label} preamp phase invert`, onOff),
    pm(`${prefix}/preamp/hpon`, `${label} low cut (HP filter) on/off`, onOff),
    pm(`${prefix}/preamp/hpf`, `${label} HP filter frequency`, { kind: 'logf', min: 20, max: 400, steps: 101 }, 'Hz'),
  ];
}

function buildGateParams(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/gate/on`, `${label} gate on/off`, onOff),
    pm(`${prefix}/gate/mode`, `${label} gate mode`, enumOf(GATE_MODE_VALUES)),
    pm(`${prefix}/gate/thr`, `${label} gate threshold`, { kind: 'linf', min: -80, max: 0, step: 0.5 }, 'dB'),
    pm(`${prefix}/gate/range`, `${label} gate range`, { kind: 'linf', min: 3, max: 60, step: 1 }, 'dB'),
    pm(`${prefix}/gate/attack`, `${label} gate attack`, { kind: 'linf', min: 0, max: 120, step: 1 }, 'ms'),
    pm(`${prefix}/gate/hold`, `${label} gate hold`, { kind: 'logf', min: 0.02, max: 2000, steps: 101 }, 'ms'),
    pm(`${prefix}/gate/release`, `${label} gate release`, { kind: 'logf', min: 5, max: 4000, steps: 101 }, 'ms'),
    pm(`${prefix}/gate/keysrc`, `${label} gate key source`, enumOf(XAIR_KEYSRC_VALUES)),
    pm(`${prefix}/gate/filter/on`, `${label} gate filter on/off`, onOff),
    pm(`${prefix}/gate/filter/type`, `${label} gate filter type`, enumOf(GATE_FILTER_TYPE_VALUES)),
    pm(`${prefix}/gate/filter/f`, `${label} gate filter frequency`, { kind: 'logf', min: 20, max: 20000, steps: 201 }, 'Hz'),
  ];
}

/** The main LR compressor has no key source. dyn/pos does not exist on X-Air (X32 only). */
function buildDynParams(prefix: string, label: string, keySource = true): PM[] {
  return [
    pm(`${prefix}/dyn/on`, `${label} dynamics on/off`, onOff),
    pm(`${prefix}/dyn/mode`, `${label} dynamics mode`, enumOf(DYN_MODE_VALUES)),
    pm(`${prefix}/dyn/det`, `${label} dynamics detection`, enumOf(DYN_DET_VALUES)),
    pm(`${prefix}/dyn/env`, `${label} dynamics envelope`, enumOf(DYN_ENV_VALUES)),
    pm(`${prefix}/dyn/thr`, `${label} dynamics threshold`, { kind: 'linf', min: -60, max: 0, step: 0.5 }, 'dB'),
    pm(`${prefix}/dyn/ratio`, `${label} dynamics ratio`, enumOf(DYN_RATIO_VALUES)),
    pm(`${prefix}/dyn/knee`, `${label} dynamics knee`, { kind: 'linf', min: 0, max: 5, step: 1 }),
    pm(`${prefix}/dyn/mgain`, `${label} dynamics makeup gain`, { kind: 'linf', min: 0, max: 24, step: 0.5 }, 'dB'),
    pm(`${prefix}/dyn/attack`, `${label} dynamics attack`, { kind: 'linf', min: 0, max: 120, step: 1 }, 'ms'),
    pm(`${prefix}/dyn/hold`, `${label} dynamics hold`, { kind: 'logf', min: 0.02, max: 2000, steps: 101 }, 'ms'),
    pm(`${prefix}/dyn/release`, `${label} dynamics release`, { kind: 'logf', min: 5, max: 4000, steps: 101 }, 'ms'),
    pm(`${prefix}/dyn/mix`, `${label} dynamics mix`, { kind: 'linf', min: 0, max: 100, step: 2 }, '%'),
    ...(keySource ? [pm(`${prefix}/dyn/keysrc`, `${label} dynamics key source`, enumOf(XAIR_KEYSRC_VALUES))] : []),
    pm(`${prefix}/dyn/auto`, `${label} dynamics auto`, onOff),
    pm(`${prefix}/dyn/filter/on`, `${label} dynamics filter on/off`, onOff),
    pm(`${prefix}/dyn/filter/type`, `${label} dynamics filter type`, enumOf(GATE_FILTER_TYPE_VALUES)),
    pm(`${prefix}/dyn/filter/f`, `${label} dynamics filter frequency`, { kind: 'logf', min: 20, max: 20000, steps: 201 }, 'Hz'),
  ];
}

/** `withMode`: buses and the main LR also pick PEQ, GEQ or TEQ, and have a 31-band graphic EQ. */
function buildEqParams(prefix: string, label: string, bands: number, typeValues: readonly string[], withMode = false): PM[] {
  const params: PM[] = [pm(`${prefix}/eq/on`, `${label} EQ on/off`, onOff)];
  if (withMode) params.push(pm(`${prefix}/eq/mode`, `${label} EQ mode`, enumOf(XAIR_EQ_MODES)));
  for (let b = 1; b <= bands; b++) {
    params.push(
      pm(`${prefix}/eq/${b}/type`, `${label} EQ band ${b} type`, enumOf(typeValues)),
      pm(`${prefix}/eq/${b}/f`, `${label} EQ band ${b} frequency`, { kind: 'logf', min: 20, max: 20000, steps: 201 }, 'Hz'),
      pm(`${prefix}/eq/${b}/g`, `${label} EQ band ${b} gain`, { kind: 'linf', min: -15, max: 15, step: 0.25 }, 'dB'),
      pm(`${prefix}/eq/${b}/q`, `${label} EQ band ${b} Q`, { kind: 'logf', min: 10, max: 0.3, steps: 72 }),
    );
  }
  if (withMode) {
    for (const band of XAIR_GEQ_BANDS) {
      params.push(pm(`${prefix}/geq/${band}`, `${label} graphic EQ ${band} Hz`, { kind: 'linf', min: -15, max: 15, step: 0.5 }, 'dB'));
    }
  }
  return params;
}

/** Insert on/off and slot (`fxslot`, the X32's `sel`); X-Air has no insert position. */
function buildInsertParams(prefix: string, label: string, slots: readonly string[] = XAIR_INSERT_SEL_VALUES): PM[] {
  return [
    pm(`${prefix}/insert/on`, `${label} insert on/off`, onOff),
    pm(`${prefix}/${XAIR_INSERT_SLOT}`, `${label} insert slot`, enumOf(slots)),
  ];
}

function buildGrpParams(prefix: string, label: string, dcaBits: number, muteBits: number): PM[] {
  return [
    pm(`${prefix}/grp/dca`, `${label} DCA group assignment`, { kind: 'bitmap', bits: dcaBits }),
    pm(`${prefix}/grp/mute`, `${label} mute group assignment`, { kind: 'bitmap', bits: muteBits }),
  ];
}

/**
 * A channel's or return's mix: mute, fader, LR assign, pan, and 10 sends (01-06 buses, 07-10 FX sends).
 * An X-Air send has no on/off: it is off at -oo. Each send has a level, a tap and grpon (follows the
 * channel's DCA/mute groups); sends 01, 03 and 05 also have a pan.
 */
function buildStripMixParams(prefix: string, label: string): PM[] {
  const t = XAIR_TOPOLOGY;
  const params: PM[] = [
    pm(`${prefix}/mix/on`, `${label} mute (OFF = muted)`, onOff),
    pm(`${prefix}/mix/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    pm(`${prefix}/mix/lr`, `${label} LR assign`, onOff),
    pm(`${prefix}/mix/pan`, `${label} pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
  ];
  for (let s = 1; s <= t.buses + t.fxSends; s++) {
    const sp = pad2(s);
    const sendLabel = s <= t.buses ? `bus ${s}` : `FX ${s - t.buses}`;
    params.push(
      pm(`${prefix}/mix/${sp}/level`, `${label} ${sendLabel} send level (-oo = off)`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
      pm(`${prefix}/mix/${sp}/grpon`, `${label} ${sendLabel} send follows the groups`, onOff),
      pm(`${prefix}/mix/${sp}/tap`, `${label} ${sendLabel} send tap`, enumOf(XAIR_SEND_TAPS)),
    );
    if (s <= t.buses && s % 2 === 1) {
      params.push(pm(`${prefix}/mix/${sp}/pan`, `${label} ${sendLabel} send pan`, { kind: 'linf', min: -100, max: 100, step: 2 }));
    }
  }
  return params;
}

function buildFxParams(prefix: string, label: string, typeValues: readonly string[]): PM[] {
  const params: PM[] = [
    pm(`${prefix}/type`, `${label} effect type`, enumOf(typeValues)),
    pm(`${prefix}/insert`, `${label} used as an insert`, onOff),
  ];
  // What a parameter is depends on the loaded effect (xair-fx.ts): the driver reads and sets it in that
  // effect's own units, so the range here is only a placeholder.
  for (let p = 1; p <= 64; p++) {
    params.push(
      pm(`${prefix}/par/${pad2(p)}`, `${label} parameter ${p}, in the loaded effect's units (osc_get names it: "Decay 1.38 s")`, { kind: 'linf', min: -100000, max: 100000, step: 0.01 }),
    );
  }
  return params;
}

/** An output's source and tap; firmware answers the source on the node itself or on /src. */
function buildOutputRouting(prefix: string, label: string, sources: number): PM[] {
  // The wire carries the index; scenes write the source's name ("Bus1").
  const scnTokens = XAIR_ROUTING_SOURCE_TOKENS.slice(0, sources);
  // What 0-17 select depends on the tap (XAIR_USB_TAPS): a socket at AIN, the channel strip at the other taps.
  const source = `${label} source: 0-15 = analog socket In 1-16 at tap AIN/AIN+M (before the channel patch), channel Ch 1-16 at `
    + 'the other taps; 16-17 aux in L/R (aux return at the channel taps); 18-25 FX 1-4 L/R, 26-31 Bus 1-6, 32-35 FX send 1-4, 36-37 Main L/R'
    + (sources > 38 ? ', 38-55 USB returns 1-18' : '');
  return [
    pm(prefix, source, { kind: 'int', min: 0, max: sources - 1, scnTokens }),
    pm(`${prefix}/src`, source, { kind: 'int', min: 0, max: sources - 1, scnTokens }),
    pm(`${prefix}/pos`, `${label} tap point: AIN = the input socket itself (src 0-15 = In 1-16); IN, PREEQ, POSTEQ, PRE, POST = that point of the channel strip (src 0-15 = Ch 1-16, IN and later follow its USB return switch); +M = silent while muted`, enumOf(XAIR_USB_TAPS)),
  ];
}

export function buildXairParameters(): ParameterMetadata[] {
  const params: PM[] = [];
  const t = XAIR_TOPOLOGY;

  // --- Channels (/ch/01-16) ---
  for (let ch = 1; ch <= t.channels; ch++) {
    const prefix = `/ch/${pad2(ch)}`;
    const label = `Channel ${ch}`;
    params.push(
      ...buildConfigParams(prefix, label),
      // Any channel can take any input: Ch N is not always In N.
      pm(`${prefix}/config/insrc`, `${label} input socket (In01-In16, L/R = aux in, OFF)`, enumOf(XAIR_INSRC_VALUES)),
      pm(`${prefix}/config/rtnsrc`, `${label} USB return it plays when rtnsw is on`, enumOf(XAIR_CH_RTNSRC_VALUES)),
      ...buildPreampParams(prefix, label),
      ...buildGateParams(prefix, label),
      ...buildDynParams(prefix, label),
      ...buildInsertParams(prefix, label),
      ...buildEqParams(prefix, label, t.eqBands, EQ_TYPE_VALUES),
      ...buildStripMixParams(prefix, label),
      ...buildGrpParams(prefix, label, t.dcaGroups, t.muteGroups),
      pm(`${prefix}/automix/group`, `${label} automix group`, enumOf(['OFF', 'X', 'Y'])),
      pm(`${prefix}/automix/weight`, `${label} automix weight`, { kind: 'linf', min: -12, max: 12, step: 0.5 }, 'dB'),
    );
  }

  // --- Aux Return (/rtn/aux: the aux in, or a USB return pair) and FX Returns (/rtn/1-4) ---
  // An FX return plays FX N's output, or with rtnsw ON the USB pair its rtnsrc names (U0102 … U1718, index 0-8), as the
  // aux return does: X-Air Edit's return source choice and the /rtn/N/config and /rtn/N/preamp nodes have the same
  // fields as /rtn/aux. Checked on an XR18 (1.26, token and index) for the aux return, not yet for the FX returns
  // (docs/tasks/host-fx-xair-fx-return-usb.md, "Verify on hardware").
  const returns: Array<[string, string]> = [['/rtn/aux', 'Aux Return']];
  for (let f = 1; f <= t.fxReturns; f++) returns.push([`/rtn/${f}`, `FX Return ${f}`]);
  for (const [prefix, label] of returns) {
    params.push(
      ...buildConfigParams(prefix, label),
      pm(`${prefix}/config/rtnsrc`, `${label} USB return pair it plays when rtnsw is on`, enumOf(XAIR_RTN_RTNSRC_VALUES)),
      pm(`${prefix}/preamp/rtntrim`, `${label} USB return trim`, { kind: 'linf', min: -18, max: 18, step: 0.25 }, 'dB'),
      pm(`${prefix}/preamp/rtnsw`, `${label} plays its USB return`, onOff),
      ...buildEqParams(prefix, label, t.eqBands, EQ_TYPE_VALUES),
      ...buildStripMixParams(prefix, label),
      ...buildGrpParams(prefix, label, t.dcaGroups, t.muteGroups),
    );
  }

  // --- FX Sends (/fxsend/1-4) ---
  for (let f = 1; f <= t.fxSends; f++) {
    const prefix = `/fxsend/${f}`;
    const label = `FX Send ${f}`;
    params.push(
      ...buildConfigParams(prefix, label),
      pm(`${prefix}/mix/on`, `${label} mute (OFF = muted)`, onOff),
      pm(`${prefix}/mix/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
      ...buildGrpParams(prefix, label, t.dcaGroups, t.muteGroups),
    );
  }

  // --- Buses (/bus/1-6) ---
  for (let b = 1; b <= t.buses; b++) {
    const prefix = `/bus/${b}`;
    const label = `Bus ${b}`;
    params.push(
      ...buildConfigParams(prefix, label),
      ...buildDynParams(prefix, label),
      ...buildInsertParams(prefix, label),
      ...buildEqParams(prefix, label, t.busEqBands, MAIN_EQ_TYPE_VALUES, true),
      pm(`${prefix}/mix/on`, `${label} mute (OFF = muted)`, onOff),
      pm(`${prefix}/mix/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
      pm(`${prefix}/mix/lr`, `${label} LR assign (a subgroup)`, onOff),
      pm(`${prefix}/mix/pan`, `${label} pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
      ...buildGrpParams(prefix, label, t.dcaGroups, t.muteGroups),
    );
  }

  // --- Main LR (/lr) ---
  {
    const prefix = '/lr';
    const label = 'Main LR';
    params.push(
      ...buildConfigParams(prefix, label),
      ...buildDynParams(prefix, label, false),
      ...buildInsertParams(prefix, label, XAIR_LR_INSERT_SEL_VALUES),
      ...buildEqParams(prefix, label, t.mainEqBands, MAIN_EQ_TYPE_VALUES, true),
      pm(`${prefix}/mix/on`, `${label} mute (OFF = muted)`, onOff),
      pm(`${prefix}/mix/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
      pm(`${prefix}/mix/pan`, `${label} balance`, { kind: 'linf', min: -100, max: 100, step: 2 }),
    );
  }

  // --- DCA Groups (/dca/1-4) ---
  for (let d = 1; d <= t.dcaGroups; d++) {
    const prefix = `/dca/${d}`;
    const label = `DCA ${d}`;
    params.push(
      pm(`${prefix}/on`, `${label} mute (OFF = muted)`, onOff),
      pm(`${prefix}/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
      ...buildConfigParams(prefix, label),
    );
  }

  // --- FX Slots (/fx/1-4) ---
  for (let f = 1; f <= t.fxSlots; f++) {
    params.push(...buildFxParams(`/fx/${f}`, `FX ${f}`, FX_TYPE_VALUES));
  }

  // --- Headamps: 01-16 the mic preamps; 17-24 a line-level trim only (the aux in and the USB returns) ---
  for (let h = 1; h <= 24; h++) {
    const prefix = `/headamp/${pad2(h)}`;
    if (h <= 16) {
      params.push(
        pm(`${prefix}/gain`, `Headamp ${h} gain`, { kind: 'linf', min: -12, max: 60, step: 0.5 }, 'dB'),
        pm(`${prefix}/phantom`, `Headamp ${h} phantom power`, onOff),
      );
    } else {
      params.push(pm(`${prefix}/gain`, `Headamp ${h} trim (line level)`, { kind: 'linf', min: -12, max: 20, step: 0.5 }, 'dB'));
    }
  }

  // --- Config: links, automix, mute groups, solo ---
  for (let ch = 1; ch <= t.channels; ch += 2) {
    params.push(pm(`/config/chlink/${ch}-${ch + 1}`, `Channel ${ch}-${ch + 1} link`, onOff));
  }
  for (let b = 1; b <= t.buses; b += 2) {
    params.push(pm(`/config/buslink/${b}-${b + 1}`, `Bus ${b}-${b + 1} link`, onOff));
  }
  params.push(
    pm('/config/linkcfg/preamp', 'Link preamp', onOff),
    pm('/config/linkcfg/eq', 'Link EQ', onOff),
    pm('/config/linkcfg/dyn', 'Link dynamics', onOff),
    pm('/config/linkcfg/fdrmute', 'Link fader/mute', onOff),
  );
  for (const group of ['X', 'Y']) params.push(pm(`/config/amixenable/${group}`, `Automix group ${group} on`, onOff));
  for (const group of ['X', 'Y']) params.push(pm(`/config/amixlock/${group}`, `Automix group ${group} locked`, onOff));
  for (let mg = 1; mg <= t.muteGroups; mg++) {
    params.push(pm(`/config/mute/${mg}`, `Mute group ${mg}`, onOff));
  }
  params.push(
    pm('/config/solo/level', 'Solo level', { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    pm('/config/solo/source', 'Solo (phones) source', enumOf(XAIR_SOLO_SOURCES)),
    pm('/config/solo/sourcetrim', 'Solo source trim', { kind: 'linf', min: -18, max: 18, step: 0.5 }, 'dB'),
    pm('/config/solo/chmode', 'Solo channel mode', enumOf(['PFL', 'AFL'])),
    pm('/config/solo/busmode', 'Solo bus mode', enumOf(['PFL', 'AFL'])),
    pm('/config/solo/dimatt', 'Solo dim attenuation', { kind: 'linf', min: -40, max: 0, step: 1 }, 'dB'),
    pm('/config/solo/dim', 'Solo dim', onOff),
    pm('/config/solo/mono', 'Solo mono', onOff),
    pm('/config/solo/mute', 'Solo mute', onOff),
    pm('/config/solo/dimpfl', 'Solo dim on PFL', onOff),
  );

  // --- Routing ---
  // Main out (01) and phones (02) have their own source list: 0 LR, 1 MON, 2-10 USB 1-2 … 17-18.
  for (let o = 1; o <= 2; o++) {
    params.push(pm(`/routing/main/${pad2(o)}`, `${o === 1 ? 'Main' : 'Phones'} output source (0 LR, 1 MON, 2-10 USB pairs)`, { kind: 'int', min: 0, max: XAIR_MAIN_OUT_SOURCES.length - 1, scnTokens: [...XAIR_MAIN_OUT_SOURCES] }));
  }
  // Aux and Ultranet (P16) outputs: 0-15 Ch 1-16, 16-17 Aux L/R, 18-25 FX 1-4 L/R, 26-31 Bus 1-6, 32-35 Send 1-4,
  // 36-37 Main L/R, 38-55 USB 1-18. USB sends: the same list without the USB returns (0-37).
  for (let o = 1; o <= t.buses; o++) params.push(...buildOutputRouting(`/routing/aux/${pad2(o)}`, `Aux output ${o}`, 56));
  for (let o = 1; o <= 16; o++) params.push(...buildOutputRouting(`/routing/p16/${pad2(o)}`, `Ultranet output ${o}`, 56));
  for (let o = 1; o <= 18; o++) params.push(...buildOutputRouting(`/routing/usb/${pad2(o)}`, `USB send ${o}`, 38));

  params.push(...buildXairGlobalParameters());

  return params;
}

let _cachedParams: ParameterMetadata[] | null = null;

export function getXairParameters(): ParameterMetadata[] {
  if (!_cachedParams) {
    _cachedParams = buildXairParameters();
  }
  return _cachedParams;
}
