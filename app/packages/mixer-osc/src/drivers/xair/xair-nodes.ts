// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import { XAIR_TOPOLOGY } from './xair-constants.js';
import { pad2 } from '../x32/x32-constants.js';

export function getXairNodePaths(): string[] {
  const paths: string[] = [];
  const t = XAIR_TOPOLOGY;

  // Config
  paths.push('config/chlink', 'config/buslink', 'config/linkcfg', 'config/solo');
  paths.push('config/amixenable', 'config/amixlock', 'config/mute');

  // Channels
  for (let ch = 1; ch <= t.channels; ch++) {
    const c = pad2(ch);
    paths.push(
      `ch/${c}/config`, `ch/${c}/preamp`, `ch/${c}/gate`, `ch/${c}/gate/filter`,
      `ch/${c}/dyn`, `ch/${c}/dyn/filter`, `ch/${c}/insert`, `ch/${c}/eq`,
    );
    for (let b = 1; b <= t.eqBands; b++) paths.push(`ch/${c}/eq/${b}`);
    paths.push(`ch/${c}/mix`);
    for (let s = 1; s <= t.buses + t.fxSends; s++) paths.push(`ch/${c}/mix/${pad2(s)}`);
    paths.push(`ch/${c}/grp`, `ch/${c}/automix`);
  }

  // FX Returns
  for (let f = 1; f <= t.fxReturns; f++) {
    paths.push(
      `rtn/${f}/config`, `rtn/${f}/preamp`, `rtn/${f}/eq`,
    );
    for (let b = 1; b <= t.eqBands; b++) paths.push(`rtn/${f}/eq/${b}`);
    paths.push(`rtn/${f}/mix`);
    for (let s = 1; s <= t.buses + t.fxSends; s++) paths.push(`rtn/${f}/mix/${pad2(s)}`);
    paths.push(`rtn/${f}/grp`);
  }

  // Aux return
  paths.push('rtn/aux/config', 'rtn/aux/preamp', 'rtn/aux/eq');
  for (let b = 1; b <= t.eqBands; b++) paths.push(`rtn/aux/eq/${b}`);
  paths.push('rtn/aux/mix');
  for (let s = 1; s <= t.buses + t.fxSends; s++) paths.push(`rtn/aux/mix/${pad2(s)}`);
  paths.push('rtn/aux/grp');

  // FX Sends
  for (let f = 1; f <= t.fxSends; f++) {
    paths.push(`fxsend/${f}/config`, `fxsend/${f}/mix`, `fxsend/${f}/grp`);
  }

  // Buses
  for (let b = 1; b <= t.buses; b++) {
    paths.push(
      `bus/${b}/config`, `bus/${b}/dyn`, `bus/${b}/dyn/filter`,
      `bus/${b}/eq`,
    );
    for (let e = 1; e <= t.busEqBands; e++) paths.push(`bus/${b}/eq/${e}`);
    paths.push(`bus/${b}/insert`, `bus/${b}/mix`, `bus/${b}/grp`, `bus/${b}/geq`);
  }

  // Main LR
  paths.push('lr/config', 'lr/dyn', 'lr/dyn/filter', 'lr/eq');
  for (let e = 1; e <= t.mainEqBands; e++) paths.push(`lr/eq/${e}`);
  paths.push('lr/insert', 'lr/mix', 'lr/geq');

  // DCAs
  for (let d = 1; d <= t.dcaGroups; d++) {
    paths.push(`dca/${d}`, `dca/${d}/config`);
  }

  // FX
  for (let f = 1; f <= t.fxSlots; f++) {
    paths.push(`fx/${f}`, `fx/${f}/par`);
  }

  // Headamps
  for (let h = 1; h <= 24; h++) paths.push(`headamp/${pad2(h)}`);

  // Routing
  for (let o = 1; o <= 2; o++) paths.push(`routing/main/${pad2(o)}`);
  for (let o = 1; o <= t.buses; o++) paths.push(`routing/aux/${pad2(o)}`);
  for (let o = 1; o <= 16; o++) paths.push(`routing/p16/${pad2(o)}`);
  for (let o = 1; o <= 18; o++) paths.push(`routing/usb/${pad2(o)}`);

  return paths.sort();
}
