// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import { XairDriver } from '../drivers/xair/xair-driver.js';
import { X32Driver } from '../drivers/x32/x32-driver.js';
import { blankScene } from '../drivers/mock/mock-scene.js';
import { humanToWireValue, wireToHumanValue } from '../drivers/shared/conversions.js';
import { fxFromWire, fxParam, fxToken } from '../drivers/xair/xair-fx.js';
import { getSceneSchema } from '../scene/scene-schema.js';
import { formatScnLine, humanToScnToken, parseScene, scnTokenToHuman } from '../scene/scn-format.js';
import type { OscArg, OscMessage } from '../osc/osc-types.js';

const FX_PAR = /^\/fx\/([1-4])\/par\/(\d\d)$/;

/**
 * The OSC side of an XR18 as the real one behaved on firmware 1.26: single typed writes change its scene, `/`
 * set-node lines are counted and ignored, /node answers a node's line. `drops` loses the writes it matches.
 */
export class FakeXr18Client {
  readonly scene = parseScene(blankScene('xair'));
  readonly sent: Array<{ address: string; args: OscArg[] }> = [];
  nodeLines = 0;
  drops: (address: string) => boolean = () => false;
  private schema = getSceneSchema('xair');

  send(address: string, ...args: OscArg[]): void {
    this.sent.push({ address, args });
    if (address === '/') {
      this.nodeLines++;
      return;
    }
    if (!this.drops(address)) this.write(address, args[0]);
  }

  sendFloat(address: string, value: number): void {
    this.send(address, value);
  }

  async request(address: string): Promise<OscMessage> {
    const meta = this.schema.meta(address);
    const located = this.schema.locate(address);
    const token = located && this.scene.get(located.node)?.[located.index];
    if (!meta || token === undefined || token === null) throw new Error(`OSC request timeout: ${address}`);
    return { address, args: [humanToWireValue(scnTokenToHuman(token, meta), meta)] };
  }

  async nodesBurst(paths: string[]): Promise<Map<string, string>> {
    const lines = new Map<string, string>();
    for (const p of paths) {
      const values = this.scene.get('/' + p);
      if (values) lines.set('/' + p, formatScnLine({ node: '/' + p, values }));
    }
    return lines;
  }

  close(): void { /* nothing to close */ }

  /**
   * What the mixer stores for one typed message, as its scene token. Channel links act as on the XR18 (OSC-057):
   * switching one on copies the odd channel onto the even one (all but its config, groups and pans) and the odd
   * socket's headamp onto the even channel's socket; while linked, a write to either channel lands on both.
   */
  private write(address: string, arg: OscArg | undefined): void {
    const link = /^\/config\/chlink\/(\d+)-(\d+)$/.exec(address);
    const wasLinked = link && this.scene.get('/config/chlink')?.[(Number(link[1]) - 1) / 2] === 'ON';
    this.store(address, arg);
    if (link && !wasLinked && this.scene.get('/config/chlink')?.[(Number(link[1]) - 1) / 2] === 'ON') this.copyLinked(Number(link[1]));
    const ch = /^\/ch\/(\d\d)\/(.+)$/.exec(address);
    if (ch && !/^(config|grp)\//.test(ch[2]!) && !/\/pan$/.test(ch[2]!)) {
      const n = Number(ch[1]);
      const partner = n % 2 ? n + 1 : n - 1;
      if (this.scene.get('/config/chlink')?.[Math.floor((n - 1) / 2)] === 'ON') this.store(`/ch/${String(partner).padStart(2, '0')}/${ch[2]}`, arg);
    }
  }

  private copyLinked(odd: number): void {
    const [from, to] = [odd, odd + 1].map((n) => `/ch/${String(n).padStart(2, '0')}`) as [string, string];
    for (const [node, values] of [...this.scene]) {
      if (!node.startsWith(`${from}/`) || /\/(config|grp)$/.test(node)) continue;
      const copy = [...values];
      if (node === `${from}/mix`) copy[3] = this.scene.get(`${to}/mix`)?.[3] ?? copy[3]!;
      this.scene.set(to + node.slice(from.length), copy);
    }
    const socket = (strip: string) => this.scene.get(`${strip}/config`)?.[2]?.replace(/^In/, '');
    const [a, b] = [socket(from), socket(to)];
    if (a && b && this.scene.has(`/headamp/${a}`)) this.scene.set(`/headamp/${b}`, [...this.scene.get(`/headamp/${a}`)!]);
  }

  private store(address: string, arg: OscArg | undefined): void {
    const located = this.schema.locate(address);
    const values = located && this.scene.get(located.node);
    if (!located || !values || arg === undefined || Buffer.isBuffer(arg)) return;
    const fx = FX_PAR.exec(address);
    if (fx) {
      const def = fxParam(this.scene.get(`/fx/${fx[1]}`)![0]!, Number(fx[2]));
      const token = def && fxToken(def, fxFromWire(def, Number(arg)));
      if (token !== undefined) values[located.index] = token;
      return;
    }
    const meta = this.schema.meta(address)!;
    values[located.index] = humanToScnToken(wireToHumanValue(arg as number | string, meta), meta);
  }
}

/** An XairDriver talking to a FakeXr18Client. */
export function fakeXr18(): { driver: XairDriver; mixer: FakeXr18Client; id: string } {
  const mixer = new FakeXr18Client();
  const driver = new XairDriver();
  Object.assign(driver, { client: mixer, connected: true });
  return { driver, mixer, id: 'xair-10.0.0.18:10024' };
}

/** The X-Air driver as it was before per-address scene writes: node lines over `/`, which the XR18 ignores. */
export class NodeLineXairDriver extends XairDriver {
  override async pushSnapshotScn(lines: string[]): Promise<void> {
    return X32Driver.prototype.pushSnapshotScn.call(this, lines);
  }
}

export function nodeLineXr18(): { driver: XairDriver; mixer: FakeXr18Client; id: string } {
  const mixer = new FakeXr18Client();
  const driver = new NodeLineXairDriver();
  Object.assign(driver, { client: mixer, connected: true });
  return { driver, mixer, id: 'xair-10.0.0.18:10024' };
}
