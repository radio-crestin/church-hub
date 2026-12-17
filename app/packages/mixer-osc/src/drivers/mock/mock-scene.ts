// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterMetadata } from '../../device/device-driver.js';
import { getX32NodePaths } from '../x32/x32-nodes.js';
import { getXairNodePaths } from '../xair/xair-nodes.js';
import { getSceneSchema } from '../../scene/scene-schema.js';
import { formatScnLine, humanToScnToken, parseScene, sceneToLines } from '../../scene/scn-format.js';

/** Every node of a console with its lowest/neutral value: an empty mixer. */
export function blankScene(deviceType: 'x32' | 'xair'): string[] {
  const schema = getSceneSchema(deviceType);
  const paths = deviceType === 'xair' ? getXairNodePaths() : getX32NodePaths();
  return paths.map((path) => {
    const node = '/' + path;
    const values = schema.fieldNames(node).map((field) => {
      const meta = schema.meta(field ? `${node}/${field}` : node);
      return meta ? humanToScnToken(defaultValue(meta), meta) : 'OFF';
    });
    return formatScnLine({ node, values: values.length > 0 ? values : ['OFF'] });
  });
}

/** A believable X32 scene for the demo mixer: a church's stage on channels 1–16, monitors, FX, a stream mix and DCAs. */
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

/** A church's stage on channels 1–16: the pulpit, singers, choir, band and playback. */
const CHANNELS: Array<[name: string, color: string, fader: number, pan: number]> = [
  ['Pastor', 'MG', -2, 0], ['Amvon', 'MG', -4, 0], ['Voce 1', 'CY', -6, -20], ['Voce 2', 'CY', -6, -10],
  ['Voce 3', 'CY', -6, 10], ['Voce 4', 'CY', -6, 20], ['Cor 1', 'GN', -8, -40], ['Cor 2', 'GN', -8, 40],
  ['Pian', 'YE', -8, 0], ['Orgă', 'YE', -10, 0], ['Chitară', 'YE', -9, -30], ['Bas', 'YE', -7, 0],
  ['Tobe', 'RD', -9, 0], ['Playback L', 'BL', -6, -100], ['Playback R', 'BL', -6, 100], ['Video', 'WH', -90, 0],
];

const MUTED = new Set(['Video']);
const VOICES = new Set(['Pastor', 'Amvon', 'Voce 1', 'Voce 2', 'Voce 3', 'Voce 4', 'Cor 1', 'Cor 2']);
const SINGERS = new Set(['Voce 1', 'Voce 2', 'Voce 3', 'Voce 4', 'Cor 1', 'Cor 2']);

const DEMO_VALUES: Array<[string, string | number]> = [
  ...CHANNELS.flatMap(([name, color, fader, pan], i): Array<[string, string | number]> => {
    const ch = `/ch/${String(i + 1).padStart(2, '0')}`;
    const on = MUTED.has(name) ? 'OFF' : 'ON';
    return [
      [`${ch}/config/name`, name], [`${ch}/config/color`, color], [`${ch}/config/source`, i + 1],
      [`${ch}/mix/on`, on], [`${ch}/mix/fader`, fader], [`${ch}/mix/pan`, pan],
      [`${ch}/mix/st`, on], [`${ch}/preamp/trim`, 0], [`${ch}/preamp/hpf`, VOICES.has(name) ? 100 : 40],
      [`${ch}/eq/on`, 'ON'], [`${ch}/eq/1/type`, 'LShv'], [`${ch}/eq/1/f`, 120], [`${ch}/eq/2/type`, 'PEQ'], [`${ch}/eq/2/f`, 500],
      [`${ch}/eq/2/q`, 2], [`${ch}/eq/3/type`, 'PEQ'], [`${ch}/eq/3/f`, 2500], [`${ch}/eq/3/q`, 2], [`${ch}/eq/4/type`, 'HShv'], [`${ch}/eq/4/f`, 8000],
      // Monitors: the singers hear themselves on 1-2, the choir and the piano on 3, the drummer the band on 4.
      [`${ch}/mix/01/on`, 'ON'], [`${ch}/mix/01/level`, SINGERS.has(name) ? -2 : -20],
      [`${ch}/mix/03/on`, 'ON'], [`${ch}/mix/03/level`, name.startsWith('Cor') || name === 'Pian' ? -4 : -18],
      [`${ch}/mix/04/on`, 'ON'], [`${ch}/mix/04/level`, VOICES.has(name) ? -20 : -8],
      [`${ch}/mix/05/on`, SINGERS.has(name) ? 'ON' : 'OFF'], [`${ch}/mix/05/level`, -12],
      [`${ch}/mix/07/on`, on], [`${ch}/mix/07/level`, -10],
    ];
  }),
  // The pastor's and the bass's compressors, a gate on the drums.
  ['/ch/01/dyn/on', 'ON'], ['/ch/01/dyn/thr', -18], ['/ch/01/dyn/ratio', '3.0'], ['/ch/01/dyn/mgain', 4], ['/ch/01/eq/3/g', 2],
  ['/ch/12/dyn/on', 'ON'], ['/ch/12/dyn/thr', -20], ['/ch/12/dyn/ratio', '4.0'],
  ['/ch/13/gate/on', 'ON'], ['/ch/13/gate/mode', 'GATE'], ['/ch/13/gate/thr', -35], ['/ch/13/gate/range', 40],
  ...['Monitor 1', 'Monitor 2', 'Monitor cor', 'Căști tobe', 'Reverb', 'Delay', 'Stream'].flatMap((name, i): Array<[string, string | number]> => {
    const bus = `/bus/${String(i + 1).padStart(2, '0')}`;
    return [[`${bus}/config/name`, name], [`${bus}/config/color`, i < 4 ? 'BL' : i < 6 ? 'CY' : 'GN'], [`${bus}/mix/on`, 'ON'], [`${bus}/mix/fader`, 0]];
  }),
  ['/main/st/config/name', 'Sală'], ['/main/st/mix/on', 'ON'], ['/main/st/mix/fader', 0],
  ['/dca/1/config/name', 'Vorbire'], ['/dca/2/config/name', 'Voci'], ['/dca/3/config/name', 'Instrumente'],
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
  // XLR 1-14 the buses, 15-16 the mains; aux outputs the first six buses; P16 the channels for personal mixers.
  ...Array.from({ length: 16 }, (_, i): Array<[string, number]> => [
    [`/outputs/main/${String(i + 1).padStart(2, '0')}/src`, i < 14 ? 4 + i : i - 13],
    [`/outputs/p16/${String(i + 1).padStart(2, '0')}/src`, 26 + i],
  ]).flat(),
  ...Array.from({ length: 6 }, (_, i): [string, number] => [`/outputs/aux/${String(i + 1).padStart(2, '0')}/src`, 4 + i]),
];
