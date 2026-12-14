// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import { X32_TOPOLOGY, pad2, pad3 } from './x32-constants.js';

export function getX32NodePaths(): string[] {
  const paths: string[] = [];
  const t = X32_TOPOLOGY;

  // Config
  for (let ch = 1; ch <= t.channels; ch += 2) paths.push(`config/chlink/${ch}-${ch + 1}`);
  for (let b = 1; b <= t.buses; b += 2) paths.push(`config/buslink/${b}-${b + 1}`);
  for (let a = 1; a <= t.auxInputs; a += 2) paths.push(`config/auxlink/${a}-${a + 1}`);
  for (let f = 1; f <= t.fxReturns; f += 2) paths.push(`config/fxlink/${f}-${f + 1}`);
  for (let m = 1; m <= t.matrices; m += 2) paths.push(`config/mtxlink/${m}-${m + 1}`);
  paths.push('config/linkcfg', 'config/mono', 'config/solo', 'config/talk', 'config/osc');
  paths.push('config/amixenable', 'config/amixlock');
  for (let mg = 1; mg <= t.muteGroups; mg++) paths.push(`config/mute/${mg}`);
  paths.push('config/routing/routswitch', 'config/routing/IN', 'config/routing/PLAY', 'config/routing/CARD');

  // Channels
  for (let ch = 1; ch <= t.channels; ch++) {
    const c = pad2(ch);
    paths.push(
      `ch/${c}/config`, `ch/${c}/delay`, `ch/${c}/preamp`,
      `ch/${c}/gate`, `ch/${c}/gate/filter`,
      `ch/${c}/dyn`, `ch/${c}/dyn/filter`,
      `ch/${c}/insert`, `ch/${c}/eq`,
    );
    for (let b = 1; b <= t.eqBands; b++) paths.push(`ch/${c}/eq/${b}`);
    paths.push(`ch/${c}/mix`);
    for (let s = 1; s <= t.buses; s++) paths.push(`ch/${c}/mix/${pad2(s)}`);
    paths.push(`ch/${c}/grp`, `ch/${c}/automix`);
  }

  // Aux Inputs
  for (let a = 1; a <= t.auxInputs; a++) {
    const ai = pad2(a);
    paths.push(`auxin/${ai}/config`, `auxin/${ai}/preamp`, `auxin/${ai}/eq`);
    for (let b = 1; b <= t.eqBands; b++) paths.push(`auxin/${ai}/eq/${b}`);
    paths.push(`auxin/${ai}/mix`);
    for (let s = 1; s <= t.buses; s++) paths.push(`auxin/${ai}/mix/${pad2(s)}`);
    paths.push(`auxin/${ai}/grp`);
  }

  // FX Returns
  for (let f = 1; f <= t.fxReturns; f++) {
    const fr = pad2(f);
    paths.push(`fxrtn/${fr}/config`, `fxrtn/${fr}/eq`);
    for (let b = 1; b <= t.eqBands; b++) paths.push(`fxrtn/${fr}/eq/${b}`);
    paths.push(`fxrtn/${fr}/mix`);
    for (let s = 1; s <= t.buses; s++) paths.push(`fxrtn/${fr}/mix/${pad2(s)}`);
    paths.push(`fxrtn/${fr}/grp`);
  }

  // Buses
  for (let b = 1; b <= t.buses; b++) {
    const bp = pad2(b);
    paths.push(
      `bus/${bp}/config`, `bus/${bp}/dyn`, `bus/${bp}/dyn/filter`,
      `bus/${bp}/eq`,
    );
    for (let e = 1; e <= t.busEqBands; e++) paths.push(`bus/${bp}/eq/${e}`);
    paths.push(`bus/${bp}/insert`, `bus/${bp}/mix`);
    for (let s = 1; s <= t.matrices; s++) paths.push(`bus/${bp}/mix/${pad2(s)}`);
    paths.push(`bus/${bp}/grp`);
  }

  // Matrices
  for (let m = 1; m <= t.matrices; m++) {
    const mp = pad2(m);
    paths.push(`mtx/${mp}/config`, `mtx/${mp}/dyn`, `mtx/${mp}/dyn/filter`, `mtx/${mp}/eq`);
    for (let e = 1; e <= t.busEqBands; e++) paths.push(`mtx/${mp}/eq/${e}`);
    paths.push(`mtx/${mp}/insert`, `mtx/${mp}/mix`);
  }

  // Main Stereo
  paths.push('main/st/config', 'main/st/dyn', 'main/st/dyn/filter', 'main/st/eq');
  for (let e = 1; e <= t.mainEqBands; e++) paths.push(`main/st/eq/${e}`);
  paths.push('main/st/insert', 'main/st/mix');
  for (let s = 1; s <= t.matrices; s++) paths.push(`main/st/mix/${pad2(s)}`);

  // Main Mono
  paths.push('main/m/config', 'main/m/dyn', 'main/m/dyn/filter', 'main/m/eq');
  for (let e = 1; e <= t.mainEqBands; e++) paths.push(`main/m/eq/${e}`);
  paths.push('main/m/insert', 'main/m/mix');

  // DCAs
  for (let d = 1; d <= t.dcaGroups; d++) {
    paths.push(`dca/${d}`, `dca/${d}/config`);
  }

  // FX
  for (let f = 1; f <= t.fxSlots; f++) {
    paths.push(`fx/${f}`, `fx/${f}/par`);
  }

  // Headamps
  for (let h = 0; h < 128; h++) paths.push(`headamp/${pad3(h)}`);

  // Outputs
  for (let o = 1; o <= 16; o++) paths.push(`outputs/main/${pad2(o)}`);
  for (let o = 1; o <= 6; o++) paths.push(`outputs/aux/${pad2(o)}`);
  for (let o = 1; o <= 16; o++) paths.push(`outputs/p16/${pad2(o)}`);

  return paths.sort();
}
