// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterMetadata } from '../device/device-driver.js';

/** One node line of a .scn scene: `/ch/01/mix ON -5.0 ON +0` → node `/ch/01/mix`, values `[ON, -5.0, ON, +0]`. */
export interface ScnNode {
  node: string;
  values: string[];
}

/** Splits a .scn line into tokens, keeping quoted strings (with their quotes) as one token. */
export function tokenizeScn(text: string): string[] {
  return text.match(/"[^"]*"|\S+/g) ?? [];
}

export function parseScnLine(line: string): ScnNode | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('/')) return null;
  const [node, ...values] = tokenizeScn(trimmed);
  return { node: node!, values };
}

export function formatScnLine({ node, values }: ScnNode): string {
  return values.length > 0 ? `${node} ${values.join(' ')}` : node;
}

/** Parses scene lines into an ordered node → values map. */
export function parseScene(lines: string[]): Map<string, string[]> {
  const scene = new Map<string, string[]>();
  for (const line of lines) {
    const parsed = parseScnLine(line);
    if (parsed) scene.set(parsed.node, parsed.values);
  }
  return scene;
}

export function sceneToLines(scene: Map<string, string[]>): string[] {
  return [...scene].map(([node, values]) => formatScnLine({ node, values }));
}

/** A field that doesn't exist now, in a scene line that has a place for it: a WING's `gate/thr` while the gate holds another model. */
export const ABSENT_TOKEN = '~';

export function unquote(token: string): string {
  return token.startsWith('"') && token.endsWith('"') && token.length >= 2 ? token.slice(1, -1) : token;
}

/** Reads a number from a .scn token: `-oo` → -Infinity, `1k20` → 1200, `+3.5` → 3.5. */
export function parseScnNumber(token: string): number {
  if (token === '-oo') return -Infinity;
  const kilo = /^(\d+)k(\d*)$/.exec(token);
  if (kilo) return Number(`${kilo[1]}.${kilo[2] || '0'}`) * 1000;
  return Number(token);
}

/** Converts a .scn token into the human value the driver API uses (dB, Hz, enum label…). */
export function scnTokenToHuman(token: string, meta: ParameterMetadata): string | number {
  const type = meta.type;
  switch (type.kind) {
    case 'string':
      return unquote(token);
    case 'enum': {
      const match = type.values.find((v) => v.toLowerCase() === token.toLowerCase());
      if (match === undefined && type.scnIndex && /^\d+$/.test(token)) return type.values[Number(token)] ?? token;
      return match ?? token;
    }
    case 'bitmap':
      return token.startsWith('%') ? parseInt(token.slice(1) || '0', 2) : Number(token);
    case 'level': {
      const n = parseScnNumber(token);
      return Number.isFinite(n) ? n : type.minDb;
    }
    case 'int': {
      const at = type.scnTokens?.findIndex((t) => t.toLowerCase() === token.toLowerCase()) ?? -1;
      return at >= 0 ? at : parseScnNumber(token);
    }
    default:
      return parseScnNumber(token);
  }
}

/** Formats a human value as a .scn token. */
export function humanToScnToken(value: string | number, meta: ParameterMetadata): string {
  const type = meta.type;
  switch (type.kind) {
    case 'string':
      return `"${String(value).replace(/"/g, '')}"`;
    case 'enum':
      if (type.scnIndex) {
        const index = typeof value === 'number' ? value : type.values.indexOf(value);
        return index >= 0 ? String(index) : String(value);
      }
      return typeof value === 'number' ? type.values[value] ?? String(value) : value;
    case 'bitmap':
      return '%' + Number(value).toString(2).padStart(type.bits, '0');
    case 'int':
      return type.scnTokens?.[Math.round(Number(value))] ?? String(Math.round(Number(value)));
    case 'level': {
      const n = Number(value);
      return n <= type.minDb ? '-oo' : signed(n, 1);
    }
    case 'linf': {
      const decimals = decimalsOf(type.step);
      return type.min < 0 ? signed(Number(value), decimals) : Number(value).toFixed(decimals);
    }
    case 'logf':
      return Number(value).toFixed(Number(value) < 10 ? 2 : 1);
  }
}

function signed(n: number, decimals: number): string {
  const text = n.toFixed(decimals);
  return n > 0 ? `+${text}` : text;
}

function decimalsOf(step: number): number {
  const text = String(step);
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : text.length - dot - 1;
}
