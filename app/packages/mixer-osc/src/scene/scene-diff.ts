// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterMetadata } from '../device/device-driver.js';
import { logToFloat } from '../drivers/shared/conversions.js';
import { XAIR_ROUTING_SOURCE_TOKENS, xairUsbSourceLabel } from '../drivers/xair/xair-constants.js';
import { ABSENT_TOKEN, parseScene, scnTokenToHuman, sceneToLines, unquote } from './scn-format.js';
import { describeAddress, formatValue, nodeSection, splitStrip, type AddressInfo, type SceneSchema } from './scene-schema.js';

/** One field that differs between two scenes (raw .scn tokens; null when the node is missing on one side). */
export interface FieldChange {
  address: string;
  node: string;
  index: number;
  oldValue: string | null;
  newValue: string | null;
}

export interface DiffEntry extends AddressInfo {
  oldValue: string | number | null;
  newValue: string | number | null;
  oldDisplay: string;
  newDisplay: string;
}

export interface DiffCategory {
  category: string;
  categoryLabel: string;
  entries: DiffEntry[];
}

export interface DiffGroup {
  strip: string;
  stripLabel: string;
  /** The strip's name on the console (e.g. "Kick"), when known. */
  stripName?: string;
  categories: DiffCategory[];
  count: number;
}

/** A token that is there: null for a missing one and for a field that doesn't exist in that state of the mixer. */
const presentToken = (token: string | undefined): string | null =>
  token === undefined || token === ABSENT_TOKEN ? null : token;

/** Field-level differences between two scenes (`before` → `after`). */
export function diffScenes(before: string[], after: string[], schema: SceneSchema): FieldChange[] {
  const a = parseScene(before);
  const b = parseScene(after);
  const nodes = [...new Set([...a.keys(), ...b.keys()])];
  const changes: FieldChange[] = [];
  for (const node of nodes) {
    const oldValues = a.get(node);
    const newValues = b.get(node);
    const count = Math.max(oldValues?.length ?? 0, newValues?.length ?? 0);
    for (let index = 0; index < count; index++) {
      const oldValue = presentToken(oldValues?.[index]);
      const newValue = presentToken(newValues?.[index]);
      if (sameValue(oldValue, newValue)) continue;
      const address = schema.fieldAddress(node, index, count);
      if (samePosition(oldValue, newValue, schema.meta(address))) continue;
      changes.push({ address, node, index, oldValue, newValue });
    }
  }
  return changes;
}

/**
 * A log-scale value the mixer writes as "7k87" and a plan as "7871.0", or "276" and "275.9": one position on its
 * grid, so no change. Seen as differences, a backup diff listed dozens of fields that weren't (OSC-057).
 */
export function samePosition(a: string | null, b: string | null, meta: ParameterMetadata | undefined): boolean {
  if (a === null || b === null || meta?.type.kind !== 'logf') return false;
  const { min, max, steps } = meta.type;
  const [x, y] = [scnTokenToHuman(a, meta), scnTokenToHuman(b, meta)];
  return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)
    && logToFloat(x, min, max, steps) === logToFloat(y, min, max, steps);
}

/** Values are equal when they read the same (`-5.0` == `-5`, `"Kick"` == `Kick`). */
export function sameValue(a: string | number | null | undefined, b: string | number | null | undefined): boolean {
  if (a === b) return true;
  if (a === null || a === undefined || b === null || b === undefined) return false;
  const sa = unquote(String(a));
  const sb = unquote(String(b));
  if (sa === sb) return true;
  if (sa.toLowerCase() === sb.toLowerCase()) return true;
  const na = Number(sa);
  const nb = Number(sb);
  return sa.trim() !== '' && sb.trim() !== '' && Number.isFinite(na) && Number.isFinite(nb) && Math.abs(na - nb) < 1e-6;
}

export function toDiffEntry(
  address: string,
  oldValue: string | number | null,
  newValue: string | number | null,
  schema: SceneSchema,
): DiffEntry {
  const info = describeAddress(address, schema);
  const display = (value: string | number | null) => xairSourceDisplay(address, value, schema) ?? formatValue(value, info.unit);
  return {
    ...info,
    oldValue,
    newValue,
    oldDisplay: display(oldValue),
    newDisplay: display(newValue),
  };
}

/**
 * An X-Air send's source on its own reads "Ch14" in the scene, but at an AIN tap that index is the socket In 14: the
 * change alone can't tell which, so it says both (on the XR18, In 14 → In 11 read "Ch14 → Ch11", OSC-057).
 */
function xairSourceDisplay(address: string, value: string | number | null, schema: SceneSchema): string | null {
  if (value === null || !/^\/routing\/(usb|aux|p16)\/\d\d\/src$/.test(address) || !schema.meta('/routing/usb/01/src')) return null;
  const token = unquote(String(value));
  const index = XAIR_ROUTING_SOURCE_TOKENS.indexOf(token as never);
  const n = index >= 0 ? index : /^\d+$/.test(token) ? Number(token) : -1;
  return n >= 0 && n <= 17 ? xairUsbSourceLabel(n) : null;
}

/** Strip names (`ch/01` → `Kick`) read from a scene's config nodes. */
export function stripNames(lines: string[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const [node, values] of parseScene(lines)) {
    if (!node.endsWith('/config') || values.length === 0 || !values[0]!.startsWith('"')) continue;
    const name = unquote(values[0]!);
    if (name) names.set(splitStrip(node)[0], name);
  }
  return names;
}

/** Groups diff entries by strip, then by section, in console order. */
export function groupDiff(entries: DiffEntry[], names: Map<string, string> = new Map()): DiffGroup[] {
  const groups = new Map<string, DiffGroup>();
  for (const entry of entries) {
    let group = groups.get(entry.strip);
    if (!group) {
      group = { strip: entry.strip, stripLabel: entry.stripLabel, stripName: names.get(entry.strip), categories: [], count: 0 };
      groups.set(entry.strip, group);
    }
    let category = group.categories.find((c) => c.category === entry.category);
    if (!category) {
      category = { category: entry.category, categoryLabel: entry.categoryLabel, entries: [] };
      group.categories.push(category);
    }
    category.entries.push(entry);
    group.count++;
  }
  return [...groups.values()].sort((x, y) => stripOrder(x.strip) - stripOrder(y.strip) || x.strip.localeCompare(y.strip, undefined, { numeric: true }));
}

const STRIP_ORDER = ['ch', 'auxin', 'rtn', 'fxrtn', 'fxsend', 'bus', 'mtx', 'main', 'lr', 'dca', 'fx', 'headamp', 'config', 'outputs', 'routing'];

function stripOrder(strip: string): number {
  const index = STRIP_ORDER.indexOf(strip.split('/')[0]!);
  return index === -1 ? STRIP_ORDER.length : index;
}

export interface ValueChange {
  address: string;
  oldValue: string | number | null;
  newValue: string | number | null;
}

/** Net effect of a sequence of changes (oldest first): first old value → last new value per address. */
export function netChanges<T extends ValueChange>(changes: T[]): Array<ValueChange & { count: number }> {
  const net = new Map<string, ValueChange & { count: number }>();
  for (const change of changes) {
    const existing = net.get(change.address);
    if (existing) {
      existing.newValue = change.newValue;
      existing.count++;
    } else {
      net.set(change.address, { address: change.address, oldValue: change.oldValue, newValue: change.newValue, count: 1 });
    }
  }
  return [...net.values()].filter((c) => !sameValue(c.oldValue, c.newValue));
}

/** Diff of two scenes as readable groups. */
export function describeSceneDiff(before: string[], after: string[], schema: SceneSchema): DiffGroup[] {
  const entries = diffScenes(before, after, schema).map((c) => toDiffEntry(c.address, c.oldValue, c.newValue, schema));
  const names = stripNames(after);
  for (const [strip, name] of stripNames(before)) if (!names.has(strip)) names.set(strip, name);
  return groupDiff(entries, names);
}

export interface SceneSelection {
  /** Strip keys to keep, e.g. `ch/01`, `bus/02`; all when empty. */
  strips?: string[];
  /** Sections to keep, e.g. `eq`, `dynamics`, `sends`; all when empty. */
  categories?: string[];
}

/** Keeps only the scene lines of the selected strips and sections. */
export function selectScene(lines: string[], selection: SceneSelection): string[] {
  const strips = new Set(selection.strips ?? []);
  const categories = new Set(selection.categories ?? []);
  return lines.filter((line) => {
    const node = line.split(' ', 1)[0]!;
    if (!node.startsWith('/')) return false;
    const { strip, category } = nodeSection(node);
    if (strips.size > 0 && !strips.has(strip)) return false;
    if (categories.size > 0 && !categories.has(category)) return false;
    return true;
  });
}

/** `base` with the nodes of `overlay` replaced (what the mixer looks like after pushing `overlay`). */
export function mergeScene(base: string[], overlay: string[]): string[] {
  const scene = parseScene(base);
  for (const [node, values] of parseScene(overlay)) scene.set(node, values);
  return sceneToLines(scene);
}
