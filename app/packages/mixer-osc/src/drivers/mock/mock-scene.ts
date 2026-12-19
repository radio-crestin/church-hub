// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterMetadata } from '../../device/device-driver.js';
import { getX32NodePaths } from '../x32/x32-nodes.js';
import { getXairNodePaths } from '../xair/xair-nodes.js';
import { getSceneSchema } from '../../scene/scene-schema.js';
import { formatScnLine, humanToScnToken, parseScene, sceneToLines } from '../../scene/scn-format.js';
import { fxDefaultTokens } from '../xair/xair-fx.js';

/**
 * The solo switches: console state a real mixer answers but keeps out of its scenes (so the node lists leave them
 * out), which a practice mixer still has to hold for solo and listen to work.
 */
export const SOLO_SWITCH_NODE = '-stat/solosw';

/** Every node of a console with its lowest/neutral value: an empty mixer. */
export function blankScene(deviceType: 'x32' | 'xair'): string[] {
  const schema = getSceneSchema(deviceType);
  const paths = [...(deviceType === 'xair' ? getXairNodePaths() : getX32NodePaths()), SOLO_SWITCH_NODE];
  const lines = paths.map((path) => {
    const node = '/' + path;
    const values = schema.fieldNames(node).map((field) => {
      const meta = schema.meta(field ? `${node}/${field}` : node);
      return meta ? humanToScnToken(defaultValue(meta), meta) : 'OFF';
    });
    return formatScnLine({ node, values: values.length > 0 ? values : ['OFF'] });
  });
  return deviceType === 'xair' ? withFxDefaults(lines) : lines;
}

/** An X Air effect slot holds its effect's own defaults, as a real XR18 does: the catalogue only has placeholders. */
function withFxDefaults(lines: string[]): string[] {
  const scene = parseScene(lines);
  for (const [node, values] of scene) {
    const slot = /^\/fx\/([1-4])\/par$/.exec(node);
    const type = slot && scene.get(`/fx/${slot[1]}`)?.[0];
    if (type) fxDefaultTokens(type).forEach((token, i) => { values[i] = token; });
  }
  return sceneToLines(scene);
}

/** A believable X32 scene for the mock mixer: a small band on channels 1–16, monitors, FX and DCAs. */
export function buildDemoScene(): string[] {
  const schema = getSceneSchema('x32');
  const scene = parseScene(blankScene('x32'));
  for (const [address, value] of DEMO_VALUES) {
    const located = schema.locate(address);
    const meta = schema.meta(address);
    const values = located && scene.get(located.node);
    if (!located || !meta || !values) continue;
    values[located.index] = humanToScnToken(value, meta);
  }
  return sceneToLines(scene);
}

function defaultValue(meta: ParameterMetadata): string | number {
  // X-Air's factory patch: channel N takes input N and USB return N.
  const patch = /^\/ch\/(\d\d)\/config\/(insrc|rtnsrc)$/.exec(meta.address);
  if (patch) return Number(patch[1]) - 1;
  const type = meta.type;
  switch (type.kind) {
    case 'string': return '';
    case 'enum': return type.values[0]!;
    case 'level': return type.minDb;
    case 'linf': return type.min < 0 && type.max > 0 ? 0 : type.min;
    case 'logf': return Math.min(type.min, type.max);
    case 'int': return type.min;
    case 'bitmap': return 0;
  }
}

const CHANNELS: Array<[name: string, color: string, fader: number, pan: number]> = [
  ['Kick', 'RD', -3, 0], ['Snare', 'RD', -5, 0], ['Hi-Hat', 'RD', -12, 30], ['Tom 1', 'RD', -9, -20],
  ['Tom 2', 'RD', -9, 20], ['OH L', 'RD', -8, -100], ['OH R', 'RD', -8, 100], ['Bass', 'GN', -4, 0],
  ['Gtr L', 'YE', -7, -60], ['Gtr R', 'YE', -7, 60], ['Keys L', 'CY', -10, -80], ['Keys R', 'CY', -10, 80],
  ['Lead Vox', 'MG', -1, 0], ['BV 1', 'MG', -8, -30], ['BV 2', 'MG', -8, 30], ['Click', 'WH', -90, 0],
];

const DEMO_VALUES: Array<[string, string | number]> = [
  ...CHANNELS.flatMap(([name, color, fader, pan], i): Array<[string, string | number]> => {
    const ch = `/ch/${String(i + 1).padStart(2, '0')}`;
    return [
      [`${ch}/config/name`, name], [`${ch}/config/color`, color], [`${ch}/config/source`, i + 1],
      [`${ch}/mix/on`, name === 'Click' ? 'OFF' : 'ON'], [`${ch}/mix/fader`, fader], [`${ch}/mix/pan`, pan],
      [`${ch}/mix/st`, name === 'Click' ? 'OFF' : 'ON'], [`${ch}/preamp/trim`, 0], [`${ch}/preamp/hpf`, i < 2 || i === 7 ? 40 : 100],
      [`${ch}/eq/on`, 'ON'], [`${ch}/eq/1/type`, 'LShv'], [`${ch}/eq/1/f`, 120], [`${ch}/eq/2/type`, 'PEQ'], [`${ch}/eq/2/f`, 500],
      [`${ch}/eq/2/q`, 2], [`${ch}/eq/3/type`, 'PEQ'], [`${ch}/eq/3/f`, 2500], [`${ch}/eq/3/q`, 2], [`${ch}/eq/4/type`, 'HShv'], [`${ch}/eq/4/f`, 8000],
      [`${ch}/mix/01/on`, 'ON'], [`${ch}/mix/01/level`, i >= 12 && i <= 14 ? -2 : -20],
      [`${ch}/mix/03/on`, 'ON'], [`${ch}/mix/03/level`, i === 15 ? 0 : -15],
      [`${ch}/mix/05/on`, i >= 12 ? 'ON' : 'OFF'], [`${ch}/mix/05/level`, -12],
    ];
  }),
  ['/ch/01/gate/on', 'ON'], ['/ch/01/gate/mode', 'GATE'], ['/ch/01/gate/thr', -35], ['/ch/01/gate/range', 40],
  ['/ch/01/eq/2/g', -4], ['/ch/01/eq/1/g', 3], ['/ch/02/gate/on', 'ON'], ['/ch/02/gate/thr', -30], ['/ch/02/eq/3/g', 2.5],
  ['/ch/13/dyn/on', 'ON'], ['/ch/13/dyn/thr', -18], ['/ch/13/dyn/ratio', '3.0'], ['/ch/13/dyn/mgain', 4], ['/ch/13/eq/3/g', 2],
  ['/ch/08/dyn/on', 'ON'], ['/ch/08/dyn/thr', -20], ['/ch/08/dyn/ratio', '4.0'],
  ...['Mon Vox', 'Mon Vox', 'Mon Drums', 'Mon Drums', 'Reverb', 'Delay'].flatMap((name, i): Array<[string, string | number]> => {
    const bus = `/bus/${String(i + 1).padStart(2, '0')}`;
    return [[`${bus}/config/name`, name], [`${bus}/config/color`, i < 4 ? 'BL' : 'CY'], [`${bus}/mix/on`, 'ON'], [`${bus}/mix/fader`, 0]];
  }),
  ['/main/st/config/name', 'Main'], ['/main/st/mix/on', 'ON'], ['/main/st/mix/fader', 0],
  ['/dca/1/config/name', 'Drums'], ['/dca/2/config/name', 'Band'], ['/dca/3/config/name', 'Vox'],
  ['/dca/1/on', 'ON'], ['/dca/2/on', 'ON'], ['/dca/3/on', 'ON'], ['/dca/1/fader', 0], ['/dca/2/fader', 0], ['/dca/3/fader', 0],
  ['/fx/1/type', 'PLAT'], ['/fx/2/type', 'DLY'],
  // Local inputs feed the channels; the USB card carries them on 1-16 but outputs on 17-32, so a
  // multitrack recording first offers to change the routing.
  ...(['1-8', '9-16', '17-24', '25-32'] as const).flatMap((block, i): Array<[string, string]> => [
    [`/config/routing/IN/${block}`, `AN${block}`], [`/config/routing/PLAY/${block}`, `AN${block}`],
    [`/config/routing/CARD/${block}`, i < 2 ? `AN${block}` : ['OUT1-8', 'OUT9-16'][i - 2]!],
  ]),
  ['/config/routing/routswitch', 'REC'],
  // Outputs patched like a stock X32 (sources: 4-19 Bus 1-16, 1-2 Main L/R, 26-57 Ch direct outs):
  // XLR 1-14 the buses, 15-16 the mains; aux outputs the first six buses (all after their faders); P16 the channels
  // for personal mixers, before the fader.
  ...Array.from({ length: 16 }, (_, i): Array<[string, string | number]> => [
    [`/outputs/main/${String(i + 1).padStart(2, '0')}/src`, i < 14 ? 4 + i : i - 13],
    [`/outputs/main/${String(i + 1).padStart(2, '0')}/pos`, 'POST'],
    [`/outputs/p16/${String(i + 1).padStart(2, '0')}/src`, 26 + i],
    [`/outputs/p16/${String(i + 1).padStart(2, '0')}/pos`, 'PRE'],
  ]).flat(),
  ...Array.from({ length: 6 }, (_, i): Array<[string, string | number]> => [
    [`/outputs/aux/${String(i + 1).padStart(2, '0')}/src`, 4 + i],
    [`/outputs/aux/${String(i + 1).padStart(2, '0')}/pos`, 'POST'],
  ]).flat(),
];
