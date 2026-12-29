// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import dgram from 'node:dgram';
import fs from 'node:fs';
import { parseScene } from '../scene/scn-format.js';
import type { OscArg } from '../osc/osc-types.js';
import { FakeXr18Client } from './fake-xr18.js';
import { automixBank, dcaBank, inputsBank, levelsBank, type MeterScene, outputsBank, QUIET_BANK_SIZES, quietBank, reductionBank, rtaBank, stripBank } from './xr18-meter-banks.js';
import { Xr18Snapshots } from './xr18-snapshots.js';

/**
 * An XR18 on UDP, for the real XairDriver (and the app) to connect to: the scene logic of FakeXr18Client (typed
 * writes change the scene, `/` set-node lines are ignored as firmware 1.26 does, /node answers a line), plus what
 * the driver needs on the wire: /info, value reads, /xremote(nfb) clients that get every write made by another
 * client, meter subscriptions as the console takes them (xr18-meter-banks has what the banks read), and the
 * console's own 64 snapshots (xr18-snapshots).
 *
 * Meters: `/meters ,s[iii] <bank> [arg arg factor]` and `/batchsubscribe ,ssiii <alias> <bank> arg arg factor` (what
 * X AIR Edit sends) stream a bank every 50 ms × its time factor (0 counts as 1) for 10 s; `/renew ,s <alias>` (none:
 * all of that client's) restarts the 10 s, `/unsubscribe ,s <alias>` stops one. A bank comes back under its alias as
 * given (X AIR Edit's `meters/1`), which for /meters is the bank itself. A channel named and switched on swells around -30 dBFS, others
 * rest at the noise floor, unless set with the emulator's own `/-emu/level ,if <meter index 0-39> <dBFS>` (a
 * negative index clears every override). `/-emu/phones ,i… <channel>…` cables the phones into those channels: they
 * read a steady level, and the noise floor while the solo bus is muted (none given takes the cable out). Each bank sent is counted in `sent`. `/-emu/quit` stops it.
 */
export interface Xr18Emulator {
  ip: string;
  port: number;
  mixer: FakeXr18Client;
  /** Meter banks sent so far, by bank (`/meters/1`). */
  sent: Map<string, number>;
  /** The meter banks some client is subscribed to now (`/meters/1`…), each until its 10 s run out. */
  meterBanks(): string[];
  /** Banks that begin this many ms after they are asked for (`/meters/8`), as over a busy network; none by default. */
  lateBanks: Map<string, number>;
  /** How many apps follow its changes now (`/xremote`). */
  followers(): number;
  /** Told of each node read (`ch/01/mix`): its line, taken before, goes out once this settles. */
  onRead: ((node: string) => void | Promise<void>) | null;
  close(): Promise<void>;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const XREMOTE_MS = 10_000;
/** A meter subscription lasts this long unless renewed. */
const METERS_MS = 10_000;
/** The console's meter clock: a bank goes out every tick × its time factor. */
const METER_TICK_MS = 50;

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

/** `mute` in the /config/solo node: level, source, sourcetrim, chmode, busmode, dimatt, dim, mono, mute. */
const SOLO_MUTE_FIELD = 8;

/** `model`: the X Air it says it is (/info): XR18 unless an XR12 or XR16 is tried (their recorder, their outs). */
export async function startXr18Emulator(
  options: { ip?: string; port?: number; scenePath?: string; model?: 'XR12' | 'XR16' | 'XR18'; channels?: number } = {},
): Promise<Xr18Emulator> {
  const ip = options.ip ?? '127.0.0.1';
  const model = options.model ?? 'XR18';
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
  const meters = new Map<string, { port: number; address: string; alias: string; name: string; bank: string; arg: number; factor: number; begins: number; until: number }>();
  const lateBanks = new Map<string, number>();
  const overrides = new Map<number, number>();
  let phonesInto: number[] = [];
  // What isn't in a scene: the solo switches and state (/-stat/...), actions. Read back as last written, 0 at first;
  // the mixer's name answers as /info does.
  const status = new Map<string, OscArg>([['/-prefs/name', `${model}-EMULATOR`]]);
  const snapshots = new Xr18Snapshots(mixer);

  const send = (to: { port: number; address: string }, address: string, args: OscArg[]) =>
    socket.send(encode(address, args), to.port, to.address);
  const value = (address: string) => mixer.scene.get(address.replace(/\/[^/]+$/, ''));
  const scene: MeterScene = {
    live: (ch) =>
      Boolean(value(`/ch/${pad2(ch)}/config/name`)?.[0]?.replace(/"/g, '')) && mixer.scene.get(`/ch/${pad2(ch)}/mix`)?.[0] === 'ON',
    override: (index) => (phonesInto.includes(index + 1) ? phonesDb() : overrides.get(index)),
    rtaSource: () => Number(status.get('/-stat/rta/source')) || 0,
  };
  /** What the phones' own cable brings back: the solo bus, unless it is muted (/config/solo/mute). */
  const phonesDb = () => (mixer.scene.get('/config/solo')?.[SOLO_MUTE_FIELD] === 'ON' ? -88 : -22);
  const sent = new Map<string, number>();

  /** Takes a subscription: a bank (`/meters/1`) under an alias (`meters/1`), its argument and time factor. */
  const subscribe = (from: { port: number; address: string }, alias: string, bank: string, arg: number, factor: number) => {
    const name = alias.replace(/^\//, '');
    const key = `${from.address}:${from.port}|${name}`;
    const address = '/' + bank.replace(/^\//, '');
    meters.set(key, {
      port: from.port, address: from.address, alias, name, bank: address, arg, factor: Math.max(1, factor),
      begins: meters.get(key)?.begins ?? Date.now() + (lateBanks.get(address) ?? 0),
      until: Date.now() + METERS_MS,
    });
  };

  let emulator: Xr18Emulator | null = null;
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
      if (address === '/-emu/phones') {
        phonesInto = args.map(Number);
        return;
      }
      if (address === '/info') return send(from, '/info', ['V0.04', `${model}-EMULATOR`, model, '1.26']);
      if (address === '/xinfo') return send(from, '/xinfo', [ip, `${model}-EMULATOR`, model, '1.26']);
      if (address === '/status') return send(from, '/status', ['active', ip, `${model}-EMULATOR`]);
      if (address === '/xremote' || address === '/xremotenfb') {
        remotes.set(who, { port: from.port, address: from.address, until: Date.now() + XREMOTE_MS });
        return;
      }
      if (address === '/meters') {
        const [bank, arg, , factor] = args as [string, number?, number?, number?];
        return subscribe(from, bank, bank, arg ?? 0, factor ?? 1);
      }
      if (address === '/batchsubscribe') {
        const [alias, bank, arg, , factor] = args as [string, string, number?, number?, number?];
        return subscribe(from, alias, bank, arg ?? 0, factor ?? 1);
      }
      if (address === '/renew' || address === '/unsubscribe') {
        const name = args[0] === undefined ? null : String(args[0]).replace(/^\//, '');
        for (const [key, sub] of meters) {
          if (!key.startsWith(`${who}|`) || (name !== null && sub.name !== name)) continue;
          if (address === '/unsubscribe') meters.delete(key);
          else sub.until = Date.now() + METERS_MS;
        }
        return;
      }
      if (address === '/node') {
        const path = String(args[0] ?? '').replace(/^\//, '');
        // A channel it doesn't have: no answer, as a small X Air.
        if (Number(/^ch\/(\d\d)/.exec(path)?.[1]) > (options.channels ?? 16)) return;
        void mixer.nodesBurst([path]).then(async (lines) => {
          const line = lines.get('/' + path);
          if (emulator?.onRead) await emulator.onRead(path);
          if (line) send(from, '/node', [line + '\n']);
        });
        return;
      }
      if (snapshots.handle(address, args, (reply) => send(from, address, reply))) return;
      if (address === '/-action/initall' && args.length > 0) {
        // Initialise: the whole scene back to the factory's, as the console does.
        for (const [node, values] of new FakeXr18Client().scene) mixer.scene.set(node, [...values]);
        return;
      }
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

  let tick = 0;
  const started = performance.now();
  // Each tick is due at its place on the console's clock, not 50 ms after the last one ran: Windows' timers wake every
  // ~15 ms, so an interval of 50 ms came out near 60 (17 banks a second, not the console's 20). A tick woken late by
  // more than a tick skips the ones missed, as the console would, rather than sending them in a burst.
  const nextTick = () => setTimeout(meterTick, started + (tick + 1) * METER_TICK_MS - performance.now());
  const meterTick = () => {
    tick = Math.max(tick + 1, Math.floor((performance.now() - started) / METER_TICK_MS));
    timer = nextTick();
    const now = Date.now();
    const t = (performance.now() - started) / 1000;
    let levels: number[] | null = null;
    for (const [key, sub] of meters) {
      if (sub.until < now) { meters.delete(key); continue; }
      if (sub.begins > now || tick % sub.factor !== 0) continue;
      levels ??= levelsBank(scene, t);
      const values =
        sub.bank === '/meters/1' ? levels
        : sub.bank === '/meters/6' ? reductionBank(levels)
        : sub.bank === '/meters/4' ? rtaBank(levels, scene.rtaSource(), t)
        : sub.bank === '/meters/0' ? stripBank(levels, sub.arg)
        : sub.bank === '/meters/2' ? inputsBank(levels)
        : sub.bank === '/meters/5' ? outputsBank(levels)
        : sub.bank === '/meters/7' ? automixBank()
        : sub.bank === '/meters/8' ? dcaBank(levels)
        : QUIET_BANK_SIZES[sub.bank] ? quietBank(QUIET_BANK_SIZES[sub.bank]!)
        : null;
      if (!values) continue;
      send(sub, sub.alias, [meterBlob(values)]);
      sent.set(sub.bank, (sent.get(sub.bank) ?? 0) + 1);
    }
  };
  let timer = nextTick();

  await new Promise<void>((resolve, reject) => {
    socket.once('error', reject);
    socket.bind(options.port ?? 10024, ip, () => resolve());
  });

  let closed = false;
  async function close(): Promise<void> {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    await new Promise<void>((resolve) => socket.close(() => resolve()));
  }

  const meterBanks = () =>
    [...new Set([...meters.values()].filter((sub) => sub.until >= Date.now()).map((sub) => sub.bank))].sort();
  const followers = () => [...remotes.values()].filter(({ until }) => until >= Date.now()).length;
  emulator = { ip, port: socket.address().port, mixer, sent, meterBanks, lateBanks, followers, onRead: null, close };
  return emulator;
}
