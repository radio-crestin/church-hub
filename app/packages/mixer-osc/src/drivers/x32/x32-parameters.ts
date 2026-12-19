// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterMetadata } from '../../device/device-driver.js';
import {
  X32_TOPOLOGY, COLOR_VALUES, GATE_MODE_VALUES, DYN_MODE_VALUES, DYN_DET_VALUES,
  DYN_ENV_VALUES, DYN_RATIO_VALUES, EQ_TYPE_VALUES, MAIN_EQ_TYPE_VALUES,
  SEND_TYPE_VALUES, BUS_SEND_TYPE_VALUES, INSERT_SEL_VALUES, GATE_FILTER_TYPE_VALUES,
  FX_TYPE_VALUES, FX_INSERT_TYPE_VALUES,
  OFF_ON, PRE_POST, X32_OUTPUT_TAPS, pad2, pad3, CARD_ROUTING_BLOCKS, CARD_ROUTING_SOURCES, INPUT_ROUTING_SOURCES, ROUTING_SWITCH_VALUES,
} from './x32-constants.js';
import { SOLO_SWITCH_COUNT, soloSwitchDescription } from '../solo-switches.js';

type PM = ParameterMetadata;

function pm(address: string, description: string, type: PM['type'], unit?: string): PM {
  const parts = address.split('/').filter(Boolean);
  const section = parts.slice(0, -1).join('/');
  return { address, description, type, unit, section };
}

function buildConfigParams(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/config/name`, `${label} name`, { kind: 'string' }),
    pm(`${prefix}/config/icon`, `${label} icon`, { kind: 'int', min: 1, max: 74 }),
    pm(`${prefix}/config/color`, `${label} color`, { kind: 'enum', values: [...COLOR_VALUES] }),
  ];
}

function buildSourceParam(prefix: string, label: string): PM {
  return pm(`${prefix}/config/source`, `${label} input source`, { kind: 'int', min: 0, max: 64 });
}

function buildPreampParams(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/preamp/trim`, `${label} preamp trim`, { kind: 'linf', min: -18, max: 18, step: 0.25 }, 'dB'),
    pm(`${prefix}/preamp/invert`, `${label} preamp phase invert`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/preamp/hpon`, `${label} low cut (HP filter) on/off`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/preamp/hpslope`, `${label} HP filter slope`, { kind: 'enum', values: ['12', '18', '24'] }),
    pm(`${prefix}/preamp/hpf`, `${label} HP filter frequency`, { kind: 'logf', min: 20, max: 400, steps: 101 }, 'Hz'),
  ];
}

function buildPreampParamsNoSlope(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/preamp/trim`, `${label} preamp trim`, { kind: 'linf', min: -18, max: 18, step: 0.25 }, 'dB'),
    pm(`${prefix}/preamp/invert`, `${label} preamp phase invert`, { kind: 'enum', values: [...OFF_ON] }),
  ];
}

function buildDelayParams(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/delay/on`, `${label} delay on/off`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/delay/time`, `${label} delay time`, { kind: 'linf', min: 0.3, max: 500, step: 0.1 }, 'ms'),
  ];
}

function buildGateParams(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/gate/on`, `${label} gate on/off`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/gate/mode`, `${label} gate mode`, { kind: 'enum', values: [...GATE_MODE_VALUES] }),
    pm(`${prefix}/gate/thr`, `${label} gate threshold`, { kind: 'linf', min: -80, max: 0, step: 0.5 }, 'dB'),
    pm(`${prefix}/gate/range`, `${label} gate range`, { kind: 'linf', min: 3, max: 60, step: 1 }, 'dB'),
    pm(`${prefix}/gate/attack`, `${label} gate attack`, { kind: 'linf', min: 0, max: 120, step: 1 }, 'ms'),
    pm(`${prefix}/gate/hold`, `${label} gate hold`, { kind: 'logf', min: 0.02, max: 2000, steps: 101 }, 'ms'),
    pm(`${prefix}/gate/release`, `${label} gate release`, { kind: 'logf', min: 5, max: 4000, steps: 101 }, 'ms'),
    pm(`${prefix}/gate/keysrc`, `${label} gate key source`, { kind: 'int', min: 0, max: 64 }),
    pm(`${prefix}/gate/filter/on`, `${label} gate filter on/off`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/gate/filter/type`, `${label} gate filter type`, { kind: 'enum', values: [...GATE_FILTER_TYPE_VALUES] }),
    pm(`${prefix}/gate/filter/f`, `${label} gate filter frequency`, { kind: 'logf', min: 20, max: 20000, steps: 201 }, 'Hz'),
  ];
}

function buildDynParams(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/dyn/on`, `${label} dynamics on/off`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/dyn/mode`, `${label} dynamics mode`, { kind: 'enum', values: [...DYN_MODE_VALUES] }),
    pm(`${prefix}/dyn/det`, `${label} dynamics detection`, { kind: 'enum', values: [...DYN_DET_VALUES] }),
    pm(`${prefix}/dyn/env`, `${label} dynamics envelope`, { kind: 'enum', values: [...DYN_ENV_VALUES] }),
    pm(`${prefix}/dyn/thr`, `${label} dynamics threshold`, { kind: 'linf', min: -60, max: 0, step: 0.5 }, 'dB'),
    pm(`${prefix}/dyn/ratio`, `${label} dynamics ratio`, { kind: 'enum', values: [...DYN_RATIO_VALUES] }),
    pm(`${prefix}/dyn/knee`, `${label} dynamics knee`, { kind: 'linf', min: 0, max: 5, step: 1 }),
    pm(`${prefix}/dyn/mgain`, `${label} dynamics makeup gain`, { kind: 'linf', min: 0, max: 24, step: 0.5 }, 'dB'),
    pm(`${prefix}/dyn/attack`, `${label} dynamics attack`, { kind: 'linf', min: 0, max: 120, step: 1 }, 'ms'),
    pm(`${prefix}/dyn/hold`, `${label} dynamics hold`, { kind: 'logf', min: 0.02, max: 2000, steps: 101 }, 'ms'),
    pm(`${prefix}/dyn/release`, `${label} dynamics release`, { kind: 'logf', min: 5, max: 4000, steps: 101 }, 'ms'),
    pm(`${prefix}/dyn/pos`, `${label} dynamics position`, { kind: 'enum', values: [...PRE_POST] }),
    pm(`${prefix}/dyn/mix`, `${label} dynamics mix`, { kind: 'linf', min: 0, max: 100, step: 5 }, '%'),
    pm(`${prefix}/dyn/auto`, `${label} dynamics auto`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/dyn/keysrc`, `${label} dynamics key source`, { kind: 'int', min: 0, max: 64 }),
    pm(`${prefix}/dyn/filter/on`, `${label} dynamics filter on/off`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/dyn/filter/type`, `${label} dynamics filter type`, { kind: 'enum', values: [...GATE_FILTER_TYPE_VALUES] }),
    pm(`${prefix}/dyn/filter/f`, `${label} dynamics filter frequency`, { kind: 'logf', min: 20, max: 20000, steps: 201 }, 'Hz'),
  ];
}

function buildDynParamsNoGate(prefix: string, label: string): PM[] {
  // Same as buildDynParams but used for buses/main that don't have gate
  return buildDynParams(prefix, label);
}

function buildEqParams(prefix: string, label: string, bands: number, typeValues: readonly string[]): PM[] {
  const params: PM[] = [
    pm(`${prefix}/eq/on`, `${label} EQ on/off`, { kind: 'enum', values: [...OFF_ON] }),
  ];
  for (let b = 1; b <= bands; b++) {
    params.push(
      pm(`${prefix}/eq/${b}/type`, `${label} EQ band ${b} type`, { kind: 'enum', values: [...typeValues] }),
      pm(`${prefix}/eq/${b}/f`, `${label} EQ band ${b} frequency`, { kind: 'logf', min: 20, max: 20000, steps: 201 }, 'Hz'),
      pm(`${prefix}/eq/${b}/g`, `${label} EQ band ${b} gain`, { kind: 'linf', min: -15, max: 15, step: 0.25 }, 'dB'),
      pm(`${prefix}/eq/${b}/q`, `${label} EQ band ${b} Q`, { kind: 'logf', min: 10, max: 0.3, steps: 72 }),
    );
  }
  return params;
}

function buildInsertParams(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/insert/on`, `${label} insert on/off`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/insert/pos`, `${label} insert position`, { kind: 'enum', values: [...PRE_POST] }),
    pm(`${prefix}/insert/sel`, `${label} insert selection`, { kind: 'enum', values: [...INSERT_SEL_VALUES] }),
  ];
}

function buildGrpParams(prefix: string, label: string): PM[] {
  return [
    pm(`${prefix}/grp/dca`, `${label} DCA group assignment`, { kind: 'bitmap', bits: 8 }),
    pm(`${prefix}/grp/mute`, `${label} mute group assignment`, { kind: 'bitmap', bits: 6 }),
  ];
}

function buildChannelMixParams(prefix: string, label: string, busCount: number): PM[] {
  const params: PM[] = [
    pm(`${prefix}/mix/on`, `${label} mute`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/mix/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    pm(`${prefix}/mix/st`, `${label} stereo assign`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/mix/pan`, `${label} pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
    pm(`${prefix}/mix/mono`, `${label} mono assign`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/mix/mlevel`, `${label} mono level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
  ];

  for (let b = 1; b <= busCount; b++) {
    const bp = pad2(b);
    params.push(
      pm(`${prefix}/mix/${bp}/on`, `${label} bus ${b} send on/off`, { kind: 'enum', values: [...OFF_ON] }),
      pm(`${prefix}/mix/${bp}/level`, `${label} bus ${b} send level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    );
    if (b % 2 === 1) {
      params.push(
        pm(`${prefix}/mix/${bp}/pan`, `${label} bus ${b} send pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
        pm(`${prefix}/mix/${bp}/type`, `${label} bus ${b} send type`, { kind: 'enum', values: [...SEND_TYPE_VALUES] }),
        pm(`${prefix}/mix/${bp}/panFollow`, `${label} bus ${b} pan follow`, { kind: 'enum', values: [...OFF_ON] }),
      );
    }
  }

  return params;
}

function buildSimpleMixParams(prefix: string, label: string, sendCount: number): PM[] {
  const params: PM[] = [
    pm(`${prefix}/mix/on`, `${label} mute`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/mix/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    pm(`${prefix}/mix/st`, `${label} stereo assign`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/mix/pan`, `${label} pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
    pm(`${prefix}/mix/mono`, `${label} mono assign`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/mix/mlevel`, `${label} mono level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
  ];

  for (let b = 1; b <= sendCount; b++) {
    const bp = pad2(b);
    params.push(
      pm(`${prefix}/mix/${bp}/on`, `${label} bus ${b} send on/off`, { kind: 'enum', values: [...OFF_ON] }),
      pm(`${prefix}/mix/${bp}/level`, `${label} bus ${b} send level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    );
    if (b % 2 === 1) {
      params.push(
        pm(`${prefix}/mix/${bp}/pan`, `${label} bus ${b} send pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
        pm(`${prefix}/mix/${bp}/type`, `${label} bus ${b} send type`, { kind: 'enum', values: [...SEND_TYPE_VALUES] }),
        pm(`${prefix}/mix/${bp}/panFollow`, `${label} bus ${b} pan follow`, { kind: 'enum', values: [...OFF_ON] }),
      );
    }
  }

  return params;
}

function buildBusMixParams(prefix: string, label: string, sendCount: number): PM[] {
  const params: PM[] = [
    pm(`${prefix}/mix/on`, `${label} mute`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/mix/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    pm(`${prefix}/mix/st`, `${label} stereo assign`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/mix/pan`, `${label} pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
    pm(`${prefix}/mix/mono`, `${label} mono assign`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/mix/mlevel`, `${label} mono level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
  ];

  for (let b = 1; b <= sendCount; b++) {
    const bp = pad2(b);
    params.push(
      pm(`${prefix}/mix/${bp}/on`, `${label} matrix ${b} send on/off`, { kind: 'enum', values: [...OFF_ON] }),
      pm(`${prefix}/mix/${bp}/level`, `${label} matrix ${b} send level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    );
    if (b % 2 === 1) {
      params.push(
        pm(`${prefix}/mix/${bp}/pan`, `${label} matrix ${b} send pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
        pm(`${prefix}/mix/${bp}/type`, `${label} matrix ${b} send type`, { kind: 'enum', values: [...BUS_SEND_TYPE_VALUES] }),
        pm(`${prefix}/mix/${bp}/panFollow`, `${label} matrix ${b} pan follow`, { kind: 'enum', values: [...OFF_ON] }),
      );
    }
  }

  return params;
}

function buildMainMixParams(prefix: string, label: string, sendCount: number): PM[] {
  const params: PM[] = [
    pm(`${prefix}/mix/on`, `${label} mute`, { kind: 'enum', values: [...OFF_ON] }),
    pm(`${prefix}/mix/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    pm(`${prefix}/mix/pan`, `${label} pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
  ];

  for (let b = 1; b <= sendCount; b++) {
    const bp = pad2(b);
    params.push(
      pm(`${prefix}/mix/${bp}/on`, `${label} matrix ${b} send on/off`, { kind: 'enum', values: [...OFF_ON] }),
      pm(`${prefix}/mix/${bp}/level`, `${label} matrix ${b} send level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    );
    if (b % 2 === 1) {
      params.push(
        pm(`${prefix}/mix/${bp}/pan`, `${label} matrix ${b} send pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
        pm(`${prefix}/mix/${bp}/type`, `${label} matrix ${b} send type`, { kind: 'enum', values: [...BUS_SEND_TYPE_VALUES] }),
        pm(`${prefix}/mix/${bp}/panFollow`, `${label} matrix ${b} pan follow`, { kind: 'enum', values: [...OFF_ON] }),
      );
    }
  }

  return params;
}

export function buildX32Parameters(): ParameterMetadata[] {
  const params: PM[] = [];
  const t = X32_TOPOLOGY;

  // --- Channels ---
  for (let ch = 1; ch <= t.channels; ch++) {
    const prefix = `/ch/${pad2(ch)}`;
    const label = `Channel ${ch}`;

    params.push(
      ...buildConfigParams(prefix, label),
      buildSourceParam(prefix, label),
      ...buildDelayParams(prefix, label),
      ...buildPreampParams(prefix, label),
      ...buildGateParams(prefix, label),
      ...buildDynParams(prefix, label),
      ...buildEqParams(prefix, label, t.eqBands, EQ_TYPE_VALUES),
      ...buildChannelMixParams(prefix, label, t.buses),
      ...buildInsertParams(prefix, label),
      ...buildGrpParams(prefix, label),
    );
  }

  // --- Aux Inputs ---
  for (let a = 1; a <= t.auxInputs; a++) {
    const prefix = `/auxin/${pad2(a)}`;
    const label = `Aux In ${a}`;

    params.push(
      ...buildConfigParams(prefix, label),
      buildSourceParam(prefix, label),
      ...buildPreampParamsNoSlope(prefix, label),
      ...buildEqParams(prefix, label, t.eqBands, EQ_TYPE_VALUES),
      ...buildSimpleMixParams(prefix, label, t.buses),
      ...buildGrpParams(prefix, label),
    );
  }

  // --- FX Returns ---
  for (let f = 1; f <= t.fxReturns; f++) {
    const prefix = `/fxrtn/${pad2(f)}`;
    const label = `FX Return ${f}`;

    params.push(
      ...buildConfigParams(prefix, label),
      ...buildEqParams(prefix, label, t.eqBands, EQ_TYPE_VALUES),
      ...buildSimpleMixParams(prefix, label, t.buses),
      ...buildGrpParams(prefix, label),
    );
  }

  // --- FX Slots (X32: /fx/1 to /fx/8) ---
  // Slots 1-4: send/return effects (full type list)
  for (let f = 1; f <= 4; f++) {
    const prefix = `/fx/${f}`;
    const label = `FX ${f}`;
    params.push(
      pm(`${prefix}/type`, `${label} effect type`, { kind: 'enum', values: [...FX_TYPE_VALUES] }),
    );
    for (let p = 1; p <= 64; p++) {
      params.push(
        pm(`${prefix}/par/${pad2(p)}`, `${label} parameter ${p}`, { kind: 'linf', min: 0, max: 100, step: 1 }, '%'),
      );
    }
  }
  // Slots 5-8: insert-only effects (reduced type list)
  for (let f = 5; f <= t.fxSlots; f++) {
    const prefix = `/fx/${f}`;
    const label = `FX ${f}`;
    params.push(
      pm(`${prefix}/type`, `${label} effect type`, { kind: 'enum', values: [...FX_INSERT_TYPE_VALUES] }),
    );
    for (let p = 1; p <= 64; p++) {
      params.push(
        pm(`${prefix}/par/${pad2(p)}`, `${label} parameter ${p}`, { kind: 'linf', min: 0, max: 100, step: 1 }, '%'),
      );
    }
  }

  // --- Buses ---
  for (let b = 1; b <= t.buses; b++) {
    const prefix = `/bus/${pad2(b)}`;
    const label = `Bus ${b}`;

    params.push(
      ...buildConfigParams(prefix, label),
      ...buildDynParamsNoGate(prefix, label),
      ...buildEqParams(prefix, label, t.busEqBands, MAIN_EQ_TYPE_VALUES),
      ...buildInsertParams(prefix, label),
      ...buildBusMixParams(prefix, label, t.matrices),
      ...buildGrpParams(prefix, label),
    );
  }

  // --- Matrices ---
  for (let m = 1; m <= t.matrices; m++) {
    const prefix = `/mtx/${pad2(m)}`;
    const label = `Matrix ${m}`;

    params.push(
      ...buildConfigParams(prefix, label),
      pm(`${prefix}/config/preamp/invert`, `${label} preamp invert`, { kind: 'enum', values: [...OFF_ON] }),
      ...buildDynParamsNoGate(prefix, label),
      ...buildEqParams(prefix, label, t.busEqBands, MAIN_EQ_TYPE_VALUES),
      ...buildInsertParams(prefix, label),
      pm(`${prefix}/mix/on`, `${label} mute`, { kind: 'enum', values: [...OFF_ON] }),
      pm(`${prefix}/mix/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    );
  }

  // --- Main Stereo ---
  {
    const prefix = '/main/st';
    const label = 'Main Stereo';
    params.push(
      ...buildConfigParams(prefix, label),
      ...buildDynParamsNoGate(prefix, label),
      ...buildEqParams(prefix, label, t.mainEqBands, MAIN_EQ_TYPE_VALUES),
      ...buildInsertParams(prefix, label),
      ...buildMainMixParams(prefix, label, t.matrices),
    );
  }

  // --- Main Mono ---
  {
    const prefix = '/main/m';
    const label = 'Main Mono';
    params.push(
      ...buildConfigParams(prefix, label),
      ...buildDynParamsNoGate(prefix, label),
      ...buildEqParams(prefix, label, t.mainEqBands, MAIN_EQ_TYPE_VALUES),
      ...buildInsertParams(prefix, label),
      pm(`${prefix}/mix/on`, `${label} mute`, { kind: 'enum', values: [...OFF_ON] }),
      pm(`${prefix}/mix/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
      pm(`${prefix}/mix/pan`, `${label} pan`, { kind: 'linf', min: -100, max: 100, step: 2 }),
    );
  }

  // --- DCA Groups ---
  for (let d = 1; d <= t.dcaGroups; d++) {
    const prefix = `/dca/${d}`;
    const label = `DCA ${d}`;
    params.push(
      pm(`${prefix}/on`, `${label} mute`, { kind: 'enum', values: [...OFF_ON] }),
      pm(`${prefix}/fader`, `${label} fader level`, { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
      pm(`${prefix}/config/name`, `${label} name`, { kind: 'string' }),
      pm(`${prefix}/config/icon`, `${label} icon`, { kind: 'int', min: 1, max: 74 }),
      pm(`${prefix}/config/color`, `${label} color`, { kind: 'enum', values: [...COLOR_VALUES] }),
    );
  }

  // --- Headamps ---
  for (let h = 0; h < 128; h++) {
    const prefix = `/headamp/${pad3(h)}`;
    params.push(
      pm(`${prefix}/gain`, `Headamp ${h} gain`, { kind: 'linf', min: -12, max: 60, step: 0.5 }, 'dB'),
      pm(`${prefix}/phantom`, `Headamp ${h} phantom power`, { kind: 'enum', values: [...OFF_ON] }),
    );
  }

  // --- Config: Link settings ---
  for (let ch = 1; ch <= t.channels; ch += 2) {
    params.push(
      pm(`/config/chlink/${ch}-${ch + 1}`, `Channel ${ch}-${ch + 1} link`, { kind: 'enum', values: [...OFF_ON] }),
    );
  }
  for (let b = 1; b <= t.buses; b += 2) {
    params.push(
      pm(`/config/buslink/${b}-${b + 1}`, `Bus ${b}-${b + 1} link`, { kind: 'enum', values: [...OFF_ON] }),
    );
  }
  for (let a = 1; a <= t.auxInputs; a += 2) {
    params.push(
      pm(`/config/auxlink/${a}-${a + 1}`, `Aux ${a}-${a + 1} link`, { kind: 'enum', values: [...OFF_ON] }),
    );
  }
  for (let f = 1; f <= t.fxReturns; f += 2) {
    params.push(
      pm(`/config/fxlink/${f}-${f + 1}`, `FX Return ${f}-${f + 1} link`, { kind: 'enum', values: [...OFF_ON] }),
    );
  }
  for (let m = 1; m <= t.matrices; m += 2) {
    params.push(
      pm(`/config/mtxlink/${m}-${m + 1}`, `Matrix ${m}-${m + 1} link`, { kind: 'enum', values: [...OFF_ON] }),
    );
  }

  // --- Config: Link config ---
  params.push(
    pm('/config/linkcfg/hadly', 'Link head amp + delay', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/linkcfg/eq', 'Link EQ', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/linkcfg/dyn', 'Link dynamics', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/linkcfg/fdrmute', 'Link fader/mute', { kind: 'enum', values: [...OFF_ON] }),
  );

  // --- Config: Mute groups ---
  for (let mg = 1; mg <= t.muteGroups; mg++) {
    params.push(
      pm(`/config/mute/${mg}`, `Mute group ${mg}`, { kind: 'enum', values: [...OFF_ON] }),
    );
  }

  // --- Config: Solo ---
  params.push(
    pm('/config/solo/level', 'Solo level', { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    pm('/config/solo/source', 'Solo source', { kind: 'int', min: 0, max: 6 }),
    pm('/config/solo/chmode', 'Solo channel mode', { kind: 'enum', values: ['PFL', 'AFL'] }),
    pm('/config/solo/busmode', 'Solo bus mode', { kind: 'enum', values: ['PFL', 'AFL'] }),
    pm('/config/solo/dcamode', 'Solo DCA mode', { kind: 'enum', values: ['PFL', 'AFL'] }),
    pm('/config/solo/exclusive', 'Solo exclusive', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/solo/followsel', 'Solo follow select', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/solo/followsolo', 'Solo follow solo', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/solo/dimatt', 'Solo dim attenuation', { kind: 'linf', min: -40, max: 0, step: 1 }, 'dB'),
    pm('/config/solo/dim', 'Solo dim', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/solo/mono', 'Solo mono', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/solo/mute', 'Solo mute', { kind: 'enum', values: [...OFF_ON] }),
  );

  // --- Which strip each solo switch solos (/-stat/solosw/01-80): the solo bus is what a solo loop hears ---
  for (let s = 1; s <= SOLO_SWITCH_COUNT.x32; s++) {
    params.push(pm(`/-stat/solosw/${pad2(s)}`, soloSwitchDescription('x32', s), { kind: 'enum', values: [...OFF_ON] }));
  }
  params.push(pm('/-stat/solo', 'Any solo is on', { kind: 'enum', values: [...OFF_ON] }));

  // --- Config: Talk ---
  params.push(
    pm('/config/talk/enable', 'Talkback enable', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/talk/source', 'Talkback source', { kind: 'enum', values: ['INT', 'EXT'] }),
    pm('/config/talk/A/level', 'Talkback A level', { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    pm('/config/talk/B/level', 'Talkback B level', { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    pm('/config/talk/A/latch', 'Talkback A latch', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/talk/B/latch', 'Talkback B latch', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/talk/A/dim', 'Talkback A dim', { kind: 'enum', values: [...OFF_ON] }),
    pm('/config/talk/B/dim', 'Talkback B dim', { kind: 'enum', values: [...OFF_ON] }),
  );

  // --- Config: Oscillator ---
  params.push(
    pm('/config/osc/level', 'Oscillator level', { kind: 'level', minDb: -90, maxDb: 10 }, 'dB'),
    pm('/config/osc/f1', 'Oscillator frequency 1', { kind: 'logf', min: 20, max: 20000, steps: 121 }, 'Hz'),
    pm('/config/osc/f2', 'Oscillator frequency 2', { kind: 'logf', min: 20, max: 20000, steps: 121 }, 'Hz'),
    pm('/config/osc/fsel', 'Oscillator frequency select', { kind: 'enum', values: ['F1', 'F2'] }),
    pm('/config/osc/type', 'Oscillator type', { kind: 'enum', values: ['SINE', 'PINK', 'WHITE'] }),
    pm('/config/osc/dest', 'Oscillator destination', { kind: 'int', min: 0, max: 25 }),
  );

  // --- Physical outputs, the node `src pos invert`: source 0 OFF, 1-3 Main L/R/M-C, 4-19 Bus 1-16, 20-25 Matrix 1-6,
  // 26-57 Ch 1-32 direct outs, 58+ aux/FX/monitor; its tap (X32_OUTPUT_TAPS); polarity ---
  const outputPorts: Array<[string, string, number]> = [['main', 'Local XLR output', 16], ['aux', 'Aux output', 6], ['p16', 'P16 output', 16]];
  for (const [port, label, count] of outputPorts) {
    for (let o = 1; o <= count; o++) {
      const prefix = `/outputs/${port}/${pad2(o)}`;
      params.push(
        pm(`${prefix}/src`, `${label} ${o} source`, { kind: 'int', min: 0, max: 76 }),
        pm(`${prefix}/pos`, `${label} ${o} tap point: IN/LC = a channel's input after its low cut, <-EQ before the EQ, EQ-> after it, PRE before the fader, POST after it; +M = silent while the channel is muted. A bus or main source is taken after its fader`, { kind: 'enum', values: [...X32_OUTPUT_TAPS] }),
        pm(`${prefix}/invert`, `${label} ${o} polarity invert`, { kind: 'enum', values: [...OFF_ON] }),
      );
    }
  }

  // --- Physical main outputs 1-16: alignment delay ---
  for (let o = 1; o <= 16; o++) {
    const prefix = `/outputs/main/${pad2(o)}/delay`;
    params.push(
      pm(`${prefix}/on`, `Output ${o} delay on/off`, { kind: 'enum', values: [...OFF_ON] }),
      pm(`${prefix}/time`, `Output ${o} delay time`, { kind: 'linf', min: 0.3, max: 500, step: 0.1 }, 'ms'),
    );
  }

  // --- Config: Card (X-USB) output routing, blocks of 8 ---
  for (const block of CARD_ROUTING_BLOCKS) {
    params.push(
      pm(`/config/routing/CARD/${block}`, `Card (USB) outputs ${block} source`, { kind: 'enum', values: [...CARD_ROUTING_SOURCES] }),
    );
  }

  // --- Config: input routing (what feeds input channels 1-32), blocks of 8; PLAY is the playback set ---
  params.push(pm('/config/routing/routswitch', 'Input routing in use: REC (IN blocks) or PLAY (PLAY blocks)', { kind: 'enum', values: [...ROUTING_SWITCH_VALUES] }));
  for (const set of ['IN', 'PLAY'] as const) {
    for (const block of CARD_ROUTING_BLOCKS) {
      params.push(
        pm(`/config/routing/${set}/${block}`, `${set === 'IN' ? 'Input' : 'Playback input'} channels ${block} source`, { kind: 'enum', values: [...INPUT_ROUTING_SOURCES] }),
      );
    }
  }

  // --- Config: Mono/LCR ---
  params.push(
    pm('/config/mono/mode', 'Mono mode', { kind: 'enum', values: ['LR+M', 'LCR'] }),
    pm('/config/mono/link', 'Mono link', { kind: 'enum', values: [...OFF_ON] }),
  );

  return params;
}

let _cachedParams: ParameterMetadata[] | null = null;

export function getX32Parameters(): ParameterMetadata[] {
  if (!_cachedParams) {
    _cachedParams = buildX32Parameters();
  }
  return _cachedParams;
}
