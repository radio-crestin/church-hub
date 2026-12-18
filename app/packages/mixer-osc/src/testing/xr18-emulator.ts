// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import dgram from 'node:dgram';
import fs from 'node:fs';
import { parseScene } from '../scene/scn-format.js';
import type { OscArg } from '../osc/osc-types.js';
import { FakeXr18Client } from './fake-xr18.js';
import { Xr18Snapshots } from './xr18-snapshots.js';

/**
 * An XR18 on UDP, for the real XairDriver (and the app) to connect to: the scene logic of FakeXr18Client (typed
 * writes change the scene, `/` set-node lines are ignored as firmware 1.26 does, /node answers a line), plus what
 * the driver needs on the wire: /info, value reads, /xremote(nfb) clients that get every write made by another
 * client, and /meters subscriptions (bank 1 levels, bank 6 gain reduction, bank 4 the RTA; 2, 3, 5, 7 and 8 the
 * inputs, effects, outputs, automix and DCAs).
 *
 * Meters: a channel that is named and switched on reads about -30 dBFS, others the noise floor, unless set with
 * the emulator's own `/-emu/level ,if <meter index 0-39> <dBFS>` (a negative index clears every override).
 * `/-emu/quit` stops it.
 */
export interface Xr18Emulator {
  ip: string;
  port: number;
  mixer: FakeXr18Client;
  /** The meter banks some client is subscribed to now (`/meters/1`…), each until its 10 s run out. */
  meterBanks(): string[];
  close(): Promise<void>;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const XREMOTE_MS = 10_000;
const METERS_MS = 10_000;
const METER_INTERVAL_MS = 100;

const floor = (count: number) => Array.from({ length: count }, () => -92 + Math.random() * 4);
/**
 * The other banks (X AIR OSC document, fw 1.11), from bank 1's levels (16 channels, then the returns, buses, sends,
 * main): the sockets and USB returns read like the channels, the outputs like the buses and main, DCAs 1-4 like
 * channels 1-4; the effects and the automix stay at the floor and 0 dB.
 */
const CONSOLE_BANKS: Record<string, (levels: number[]) => number[]> = {
  '/meters/2': (l) => [...l.slice(0, 16), ...floor(2), ...l.slice(0, 16), ...floor(2)],
  '/meters/3': () => floor(56),
  '/meters/5': (l) => [
    ...l.slice(26, 32),
    l[36]!,
    l[37]!,
    ...l.slice(0, 16),
    ...l.slice(0, 16),
    ...floor(2),
    l[38]!,
    l[39]!,
  ],
  '/meters/7': () => new Array(16).fill(0),
  '/meters/8': (l) => l.slice(0, 4),
};

function oscString(s: string): Buffer {
  const raw = Buffer.from(s + '\0', 'utf8');
  return Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4)]);
}

function encode(address: string, args: OscArg[]): Buffer {
  let tags = ',';
  const parts: Buffer[] = [];
  for (const arg of args) {
    if (typeof arg === 'number') {
      const b = Buffer.alloc(4);
      if (Number.isInteger(arg)) { tags += 'i'; b.writeInt32BE(arg); } else { tags += 'f'; b.writeFloatBE(arg); }
      parts.push(b);
    } else if (typeof arg === 'string') {
      tags += 's';
      parts.push(oscString(arg));
    } else if (Buffer.isBuffer(arg)) {
      tags += 'b';
      const size = Buffer.alloc(4);
      size.writeInt32BE(arg.length);
      parts.push(size, arg, Buffer.alloc((4 - (arg.length % 4)) % 4));
    }
  }
  return Buffer.concat([oscString(address), oscString(tags), ...parts]);
}

function decode(buf: Buffer): { address: string; args: OscArg[]; types: string } | null {
  let offset = 0;
  const str = () => {
    const end = buf.indexOf(0, offset);
    if (end < 0) return '';
    const s = buf.toString('utf8', offset, end);
    offset = end + 1 + ((4 - ((end + 1) % 4)) % 4);
    return s;
  };
  const address = str();
  if (!address) return null;
  const types = str();
  const args: OscArg[] = [];
  for (const tag of types.slice(1)) {
    if (tag === 'i') { args.push(buf.readInt32BE(offset)); offset += 4; }
    else if (tag === 'f') { args.push(buf.readFloatBE(offset)); offset += 4; }
    else if (tag === 's') args.push(str());
    else if (tag === 'b') {
      const size = buf.readInt32BE(offset);
      args.push(buf.subarray(offset + 4, offset + 4 + size));
      offset += 4 + size + ((4 - (size % 4)) % 4);
    }
  }
  return { address, args, types };
}

/** A meter blob as the XR18 sends it: int32 LE count, then count int16 LE values in dB × 256. */
function meterBlob(values: number[]): Buffer {
  const blob = Buffer.alloc(4 + values.length * 2);
  blob.writeInt32LE(values.length, 0);
  values.forEach((db, i) => blob.writeInt16LE(Math.max(-32768, Math.min(0, Math.round(db * 256))), 4 + i * 2));
  return blob;
}

export async function startXr18Emulator(options: { ip?: string; port?: number; scenePath?: string } = {}): Promise<Xr18Emulator> {
  const ip = options.ip ?? '127.0.0.1';
  const mixer = new FakeXr18Client();
  if (options.scenePath) {
    const lines = fs.readFileSync(options.scenePath, 'utf8').split(/\r?\n/).filter((l) => l.startsWith('/'));
    for (const [node, values] of parseScene(lines)) {
      // Only the nodes the X-Air schema knows, so a write and a read agree.
      if (mixer.scene.has(node)) mixer.scene.set(node, values);
    }
  }
  const socket = dgram.createSocket('udp4');
  const remotes = new Map<string, { port: number; address: string; until: number }>();
  const meters = new Map<string, { port: number; address: string; bank: string; until: number }>();
  const overrides = new Map<number, number>();
  // What isn't in a scene: the solo switches and state (/-stat/...), actions. Read back as last written, 0 at first.
  const status = new Map<string, OscArg>();
  const snapshots = new Xr18Snapshots(mixer);

  const send = (to: { port: number; address: string }, address: string, args: OscArg[]) =>
    socket.send(encode(address, args), to.port, to.address);
  const value = (address: string) => mixer.scene.get(address.replace(/\/[^/]+$/, ''));
  const levels = (): number[] => {
    const out: number[] = [];
    const noise = () => -92 + Math.random() * 4;
    for (let ch = 1; ch <= 16; ch++) {
      const name = value(`/ch/${pad2(ch)}/config/name`)?.[0]?.replace(/"/g, '') ?? '';
      const on = mixer.scene.get(`/ch/${pad2(ch)}/mix`)?.[0] === 'ON';
      out.push(name && on ? -30 + Math.random() * 6 : noise());
    }
    while (out.length < 40) out.push(noise());
    for (const [i, db] of overrides) out[i] = db;
    return out;
  };

  socket.on('message', (buf, from) => {
    const msg = decode(buf);
    if (!msg) return;
    const who = `${from.address}:${from.port}`;
    const { address, args } = msg;
    try {
      if (address === '/-emu/quit') { void close(); return; }
      if (address === '/-emu/level') {
        const [index, db] = args as [number, number];
        if (index < 0) overrides.clear(); else overrides.set(index, db);
        return;
      }
      if (address === '/info') return send(from, '/info', ['V0.04', 'XR18-EMULATOR', 'XR18', '1.26']);
      if (address === '/xinfo') return send(from, '/xinfo', [ip, 'XR18-EMULATOR', 'XR18', '1.26']);
      if (address === '/status') return send(from, '/status', ['active', ip, 'XR18-EMULATOR']);
      if (address === '/xremote' || address === '/xremotenfb') {
        remotes.set(who, { port: from.port, address: from.address, until: Date.now() + XREMOTE_MS });
        return;
      }
      if (address === '/meters' || address === '/renew') {
        const bank = '/' + String(args[0] ?? '').replace(/^\//, '');
        meters.set(`${who}${bank}`, { port: from.port, address: from.address, bank, until: Date.now() + METERS_MS });
        return;
      }
      if (address === '/node') {
        const path = String(args[0] ?? '').replace(/^\//, '');
        void mixer.nodesBurst([path]).then((lines) => {
          const line = lines.get('/' + path);
          if (line) send(from, '/node', [line + '\n']);
        });
        return;
      }
      if (snapshots.handle(address, args, (reply) => send(from, address, reply))) return;
      if (address.startsWith('/-')) {
        if (args.length === 0) send(from, address, [status.get(address) ?? 0]);
        else status.set(address, args[0]!);
        if (args.length === 0) return;
        // The scene's own (/-stat/solosw): its /node read answers what was written.
        mixer.send(address, ...args);
        for (const [key, remote] of remotes) if (key !== who && remote.until >= Date.now()) send(remote, address, args);
        return;
      }
      if (args.length === 0) {
        mixer.request(address).then((reply) => send(from, reply.address, reply.args), () => { /* unknown: no answer, as the mixer */ });
        return;
      }
      mixer.send(address, ...args);
      if (address === '/') return;
      // Every other client watching gets the write as it came in.
      const now = Date.now();
      for (const [key, remote] of remotes) {
        if (remote.until < now) remotes.delete(key);
        else if (key !== who) send(remote, address, args);
      }
    } catch {
      /* a malformed message: the mixer ignores it */
    }
  });

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, sub] of meters) {
      if (sub.until < now) { meters.delete(key); continue; }
      if (sub.bank === '/meters/1') send(sub, '/meters/1', [meterBlob(levels())]);
      else if (sub.bank === '/meters/6') send(sub, '/meters/6', [meterBlob(new Array(39).fill(0))]);
      else if (sub.bank === '/meters/4') send(sub, '/meters/4', [meterBlob(Array.from({ length: 100 }, () => -70 + Math.random() * 10))]);
      else if (CONSOLE_BANKS[sub.bank]) send(sub, sub.bank, [meterBlob(CONSOLE_BANKS[sub.bank]!(levels()))]);
    }
  }, METER_INTERVAL_MS);

  await new Promise<void>((resolve, reject) => {
    socket.once('error', reject);
    socket.bind(options.port ?? 10024, ip, () => resolve());
  });

  let closed = false;
  async function close(): Promise<void> {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    await new Promise<void>((resolve) => socket.close(() => resolve()));
  }

  const meterBanks = () =>
    [...new Set([...meters.values()].filter((sub) => sub.until >= Date.now()).map((sub) => sub.bank))].sort();
  return { ip, port: socket.address().port, mixer, meterBanks, close };
}
