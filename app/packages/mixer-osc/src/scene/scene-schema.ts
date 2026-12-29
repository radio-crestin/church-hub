// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterMetadata } from '../device/device-driver.js';
import { getX32Parameters } from '../drivers/x32/x32-parameters.js';
import { getXairParameters } from '../drivers/xair/xair-parameters.js';
import { pacer } from '../drivers/shared/pacer.js';
import { getWingNodePaths, getWingParameters, prepareWingParameters } from '../drivers/wing/wing-parameters.js';
import { getX32NodePaths } from '../drivers/x32/x32-nodes.js';
import { getXairNodePaths } from '../drivers/xair/xair-nodes.js';

/**
 * Maps between parameter addresses (`/ch/01/mix/fader`) and the fields of .scn node lines
 * (`/ch/01/mix` field 1), and gives every address a readable strip / section / field label.
 */

export interface AddressInfo {
  address: string;
  node: string;
  field: string;
  /** Strip key, e.g. `ch/01`, `bus/03`, `main/st`, `config`. */
  strip: string;
  stripLabel: string;
  /** Section of the strip, e.g. `eq`, `dynamics`, `sends`. */
  category: string;
  categoryLabel: string;
  fieldLabel: string;
  unit?: string;
}

const DYN_ORDER = ['on', 'mode', 'det', 'env', 'thr', 'ratio', 'knee', 'mgain', 'attack', 'hold', 'release', 'pos', 'keysrc', 'mix', 'auto'];
const MIX_WITH_STEREO = ['on', 'fader', 'st', 'pan', 'mono', 'mlevel'];
const MASTER_STRIPS = /^\/(main\/(st|m)|mtx\/\d+|lr)\//;

export class SceneSchema {
  private paramsByAddress = new Map<string, ParameterMetadata>();
  private fieldsByNode = new Map<string, string[]>();
  private nodes: Set<string>;

  /** `nodePaths`: the device's .scn nodes without leading slash, e.g. `ch/01/mix`. */
  constructor(params: ParameterMetadata[], nodePaths: string[]) {
    this.nodes = new Set(nodePaths.map((p) => '/' + p));
    for (const p of params) this.add(p);
  }

  add(p: ParameterMetadata): void {
    this.paramsByAddress.set(p.address, p);
    const node = '/' + p.section;
    const fields = this.fieldsByNode.get(node) ?? [];
    fields.push(p.address.slice(node.length + 1));
    this.fieldsByNode.set(node, fields);
  }

  meta(address: string): ParameterMetadata | undefined {
    return this.paramsByAddress.get(address);
  }

  /** Field names of a node, in .scn order; padded with `#n` when the line has more values than we know. */
  fieldNames(node: string, valueCount?: number): string[] {
    const known = this.knownFields(node);
    if (valueCount === undefined || known.length >= valueCount) return known;
    const padded = [...known];
    for (let i = known.length; i < valueCount; i++) padded.push(`#${i + 1}`);
    return padded;
  }

  /** Where a parameter lives in a .scn scene. */
  locate(address: string): { node: string; index: number } | null {
    if (this.nodes.has(address) && this.paramsByAddress.has(address)) return { node: address, index: 0 };
    const cut = address.lastIndexOf('/');
    const node = address.slice(0, cut);
    const index = this.knownFields(node).indexOf(address.slice(cut + 1));
    if (index !== -1) return { node, index };
    if (this.paramsByAddress.has(address) && this.knownFields(address).length === 0) {
      return { node: address, index: 0 };
    }
    return null;
  }

  /** Every node a whole scene of the device has (`/ch/01/eq/1`). */
  get nodePaths(): string[] {
    return [...this.nodes];
  }

  /** Whether the device's scene has this node (`/ch/01/eq/1`). */
  hasNode(node: string): boolean {
    return this.nodes.has(node);
  }

  /** Address of a node's n-th field (the node itself for single-value nodes like `/config/mute/1`). */
  fieldAddress(node: string, index: number, valueCount: number): string {
    const field = this.fieldNames(node, valueCount)[index];
    if (field === undefined || field === '') return node;
    return `${node}/${field}`;
  }

  private knownFields(node: string): string[] {
    const fields = this.fieldsByNode.get(node);
    if (!fields) {
      if (this.paramsByAddress.has(node)) return [''];
      if (node.endsWith('/automix')) return ['group', 'weight'];
      return [];
    }
    // X32 order (key source before mix); X-Air dynamics have no pos and keep the catalogue's order.
    if (node.endsWith('/dyn') && fields.includes('pos')) {
      const ordered = DYN_ORDER.filter((f) => fields.includes(f) || f === 'keysrc');
      return MASTER_STRIPS.test(node + '/') ? ordered.filter((f) => f !== 'keysrc') : ordered;
    }
    if (node.endsWith('/mix') && !fields.includes('st') && fields.includes('mono')) {
      return MIX_WITH_STEREO;
    }
    return fields;
  }
}

const schemas = new Map<string, SceneSchema>();

const SCHEMAS = {
  x32: () => new SceneSchema(getX32Parameters(), getX32NodePaths()),
  xair: () => new SceneSchema(getXairParameters(), getXairNodePaths()),
  wing: () => new SceneSchema(getWingParameters(), getWingNodePaths()),
};

/** Builds a WING's schema and its parameters in pieces, before a connection first needs them. */
export async function prepareWingSchema(): Promise<void> {
  await prepareWingParameters();
  if (schemas.has('wing')) return;
  const schema = new SceneSchema([], getWingNodePaths());
  const pace = pacer();
  for (const p of getWingParameters()) {
    schema.add(p);
    await pace();
  }
  if (!schemas.has('wing')) schemas.set('wing', schema);
}

/** The scene schema for a device type (`mock` mixers use the X32 layout). */
export function getSceneSchema(deviceType: string): SceneSchema {
  const key = deviceType === 'xair' || deviceType === 'wing' ? deviceType : 'x32';
  let schema = schemas.get(key);
  if (!schema) {
    schema = SCHEMAS[key]();
    schemas.set(key, schema);
  }
  return schema;
}

// --- Labels ---

const STRIP_LABELS: Record<string, string> = {
  ch: 'Ch', auxin: 'Aux In', fxrtn: 'FX Return', rtn: 'FX Return', bus: 'Bus', mtx: 'Matrix',
  dca: 'DCA', fx: 'FX', fxsend: 'FX Send', headamp: 'Head Amp',
};

const CATEGORY_LABELS: Record<string, string> = {
  config: 'Name & color', input: 'Input', gate: 'Gate', dynamics: 'Dynamics', eq: 'EQ',
  insert: 'Insert', mix: 'Fader & pan', sends: 'Sends', groups: 'Groups', automix: 'Automix',
  fx: 'Effect', geq: 'Graphic EQ', peq: 'Pre-send EQ', tool: 'Tone filter', console: 'Console', routing: 'Routing',
};

const FIELD_LABELS: Record<string, Record<string, string>> = {
  config: { name: 'Name', icon: 'Icon', color: 'Color', source: 'Source' },
  preamp: { trim: 'Trim', invert: 'Phase invert', hpon: 'Low cut', hpslope: 'Low cut slope', hpf: 'Low cut freq', rtnsw: 'USB return', rtntrim: 'USB return trim' },
  delay: { on: 'Delay', time: 'Delay time' },
  gate: { on: 'Gate', mode: 'Gate mode', thr: 'Threshold', range: 'Range', attack: 'Attack', hold: 'Hold', release: 'Release', keysrc: 'Key source' },
  dyn: {
    on: 'Compressor', mode: 'Mode', det: 'Detector', env: 'Envelope', thr: 'Threshold', ratio: 'Ratio', knee: 'Knee',
    mgain: 'Makeup gain', attack: 'Attack', hold: 'Hold', release: 'Release', pos: 'Position', keysrc: 'Key source', mix: 'Mix', auto: 'Auto makeup',
  },
  filter: { on: 'Key filter', type: 'Key filter type', f: 'Key filter freq' },
  eq: { on: 'EQ', type: 'type', f: 'freq', g: 'gain', q: 'Q' },
  mix: { on: 'On', fader: 'Fader', pan: 'Pan', st: 'Stereo bus', mono: 'Mono bus', mlevel: 'Mono level', lr: 'LR bus' },
  send: { on: 'on', level: 'level', pan: 'pan', type: 'tap', panFollow: 'pan follow', grpon: 'group' },
  grp: { dca: 'DCA groups', mute: 'Mute groups' },
  insert: { on: 'Insert', pos: 'Position', sel: 'Insert slot' },
  headamp: { gain: 'Gain', phantom: '+48V' },
};

/** Splits a node into its strip key and the rest: `/ch/01/eq/2` → [`ch/01`, `eq/2`]. */
export function splitStrip(node: string): [string, string] {
  const parts = node.replace(/^\//, '').split('/');
  const [top, second] = parts as [string, string | undefined];
  if (top === 'lr') return ['lr', parts.slice(1).join('/')];
  if (['config', 'outputs', 'routing', '-prefs', '-stat'].includes(top)) return [top, parts.slice(1).join('/')];
  if (second === undefined) return [top, ''];
  return [`${top}/${second}`, parts.slice(2).join('/')];
}

export function stripLabel(strip: string): string {
  if (strip === 'main/st' || strip === 'lr') return 'Main LR';
  if (strip === 'main/m') return 'Main Mono';
  if (strip === 'rtn/aux') return 'Aux Return';
  const main = /^main\/(\d)$/.exec(strip)?.[1];
  if (main) return `Main ${main}`;
  if (strip === 'config') return 'Console';
  if (strip === 'outputs' || strip === 'routing') return 'Routing';
  const [top, index] = strip.split('/');
  const label = STRIP_LABELS[top!];
  if (!label || index === undefined) return strip;
  const n = Number(index);
  return `${label} ${top === 'headamp' ? index : Number.isNaN(n) ? index : n}`;
}

/** Strip and section of a .scn node, e.g. `/ch/01/eq/2` → `ch/01`, `eq`. */
export function nodeSection(node: string): { strip: string; category: string } {
  const [strip, rest] = splitStrip(node);
  return { strip, category: categoryOf(strip, rest) };
}

function categoryOf(strip: string, rest: string): string {
  if (strip === 'config') return 'console';
  if (strip === 'outputs' || strip === 'routing') return 'routing';
  const head = rest.split('/')[0];
  if (rest === '') return strip.startsWith('fx/') ? 'fx' : strip.startsWith('headamp/') ? 'input' : 'mix';
  if (head === 'preamp' || head === 'delay') return 'input';
  if (head === 'dyn') return 'dynamics';
  if (head === 'mix') return rest === 'mix' ? 'mix' : 'sends';
  if (head === 'grp') return 'groups';
  if (head === 'par') return 'fx';
  return head!;
}

function fieldLabelOf(strip: string, rest: string, field: string, address: string): string {
  const segments = rest.split('/').filter(Boolean);
  const head = segments[0] ?? '';
  if (strip === 'config' || strip === 'outputs' || strip === 'routing') {
    return humanize([...segments, field].filter(Boolean).join(' '));
  }
  if (rest === '' && strip.startsWith('headamp/')) return FIELD_LABELS.headamp![field] ?? humanize(field);
  if (rest === '' && strip.startsWith('fx/')) return field === 'type' ? 'Type' : humanize(field);
  if (rest === '') return FIELD_LABELS.mix![field] ?? humanize(field);
  if (head === 'par') return `Param ${Number(field) || field}`;
  if ((head === 'gate' || head === 'dyn') && segments[1] === 'filter') return FIELD_LABELS.filter![field] ?? humanize(field);
  if (head === 'eq' && segments[1]) return `Band ${segments[1]} ${FIELD_LABELS.eq![field] ?? field}`;
  // A WING's sends to its matrices (`mix/mx3`) and mains (`mix/m2`).
  const wingSend = head === 'mix' ? /^(mx|m)(\d)$/.exec(segments[1] ?? '') : null;
  if (wingSend) return `${wingSend[1] === 'mx' ? 'Matrix' : 'Main'} ${wingSend[2]} send ${FIELD_LABELS.send![field] ?? field}`;
  if (head === 'mix' && segments[1]) {
    const target = strip.startsWith('bus/') || strip.startsWith('main/') ? 'Matrix' : 'Bus';
    return `${target} ${Number(segments[1])} send ${FIELD_LABELS.send![field] ?? field}`;
  }
  const labels = FIELD_LABELS[head];
  return labels?.[field] ?? humanize(field || address.split('/').pop() || '');
}

function humanize(text: string): string {
  const spaced = text.replace(/[_-]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Readable description of one parameter address. */
export function describeAddress(address: string, schema: SceneSchema): AddressInfo {
  const located = schema.locate(address);
  const node = located?.node ?? address.slice(0, address.lastIndexOf('/'));
  const field = located && located.node === address ? '' : address.slice(node.length + 1);
  const [strip, rest] = splitStrip(node);
  const category = categoryOf(strip, rest);
  return {
    address,
    node,
    field,
    strip,
    stripLabel: stripLabel(strip),
    category,
    categoryLabel: CATEGORY_LABELS[category] ?? humanize(category),
    fieldLabel: fieldLabelOf(strip, rest, field, address),
    unit: schema.meta(address)?.unit,
  };
}

/** Readable values: strips quotes, `-oo` → `-∞`, adds the unit, kHz for big frequencies. */
export function formatValue(value: string | number | null | undefined, unit?: string): string {
  if (value === null || value === undefined) return '—';
  let text = typeof value === 'number' ? String(value) : value;
  if (text.startsWith('"')) return text.slice(1, -1) || '(empty)';
  if (text === '-oo' || (typeof value === 'number' && unit === 'dB' && value <= -90)) return unit ? `-∞ ${unit}` : '-∞';
  const kilo = /^(\d+)k(\d*)$/.exec(text);
  if (kilo) text = String(Number(`${kilo[1]}.${kilo[2] || '0'}`) * 1000);
  const n = Number(text);
  if (unit === 'Hz' && Number.isFinite(n) && n >= 1000) return `${trimNumber(n / 1000)} kHz`;
  if (Number.isFinite(n) && text.trim() !== '') text = (text.startsWith('+') ? '+' : '') + trimNumber(n);
  return unit ? `${text} ${unit}` : text;
}

function trimNumber(n: number): string {
  return String(Math.round(n * 100) / 100);
}
