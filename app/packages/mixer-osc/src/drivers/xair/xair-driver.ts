// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterMetadata, ParameterValue, SetOptions } from '../../device/device-driver.js';
import { assertWritable } from '../../device/write-guard.js';
import type { MeterBankDef } from '../x32/x32-meters.js';
import { SCENE_SETTLE_MS, X32Driver } from '../x32/x32-driver.js';
import { pad2 } from '../x32/x32-constants.js';
import { humanToWireValue } from '../shared/conversions.js';
import { getSceneSchema } from '../../scene/scene-schema.js';
import { parseScene, scnTokenToHuman } from '../../scene/scn-format.js';
import type { NodesRead } from '../../osc/osc-client.js';
import { logger } from '../../logger.js';
import { getXairParameters } from './xair-parameters.js';
import { getXairNodePaths } from './xair-nodes.js';
import { getXairConsoleMeterBanks, getXairMeterBanks, getXairMeterAddresses } from './xair-meters.js';
import { XAIR_PORT } from './xair-constants.js';
import { fxDisplay, fxFromToken, fxFromWire, fxParam, fxToWire, type FxParamDef } from './xair-fx.js';

const FX_PAR = /^\/fx\/([1-4])\/par\/(\d\d)$/;
const FX_TYPE = /^\/fx\/([1-4])\/type$/;
/** A scene push sends this many messages, then waits SCENE_WRITE_PAUSE_MS (about 1600 a second). */
const SCENE_WRITE_BATCH = 16;
const SCENE_WRITE_PAUSE_MS = 10;

export class XairDriver extends X32Driver {
  override readonly deviceType: string = 'xair';
  /** The effect each slot holds, as last read, written or reported: what its parameters' values mean. */
  private fxTypes = new Map<number, string>();

  protected override getDefaultPort(): number {
    return XAIR_PORT;
  }

  protected override getParameters(): ParameterMetadata[] {
    return getXairParameters();
  }

  protected override getNodePaths(): string[] {
    return getXairNodePaths();
  }

  protected override getMeterBanks(): MeterBankDef[] {
    return getXairMeterBanks();
  }

  protected override getMeterAddresses(): string[] {
    return getXairMeterAddresses();
  }

  protected override getConsoleMeterBanks(): MeterBankDef[] {
    return getXairConsoleMeterBanks();
  }

  protected override getProtocol(): 'x32' | 'xair' {
    return 'xair';
  }

  /**
   * /fx/N/par/NN in the real units of the effect loaded in slot N (ms, s, Hz, dB, %; a choice as its word, "1/4"),
   * not a bare 0-100 %. Other addresses go through the catalogue as usual.
   */
  override async getParameter(address: string): Promise<ParameterValue> {
    const fx = FX_PAR.exec(address);
    if (!fx) {
      const pv = await super.getParameter(address);
      const slot = FX_TYPE.exec(address);
      if (slot) this.fxTypes.set(Number(slot[1]), String(pv.value));
      return pv;
    }
    const def = await this.fxParamAt(Number(fx[1]), Number(fx[2]), address);
    const msg = await this.client!.request(address, 3000);
    const raw = msg.args[0];
    if (typeof raw !== 'number' || Number.isNaN(raw)) throw new Error(`No value returned for ${address}`);
    const value = fxFromWire(def, raw);
    // A choice reads as its word ("1/4", "ON"), like the catalogue's other enums.
    const pv: ParameterValue = { address, value: def.choice ? def.choices?.[value] ?? value : value, displayValue: fxDisplay(def, value) };
    this.state.set(address, pv);
    return pv;
  }

  override async setParameter(address: string, value: string | number, options?: SetOptions): Promise<ParameterValue> {
    const fx = FX_PAR.exec(address);
    if (!fx) return super.setParameter(address, value, options);
    assertWritable(this.findParameter(address), options);
    const def = await this.fxParamAt(Number(fx[1]), Number(fx[2]), address);
    // A choice takes its word ("1/4") or its index.
    const word = typeof value === 'string' && def.choices ? def.choices.indexOf(value) : -1;
    const n = word >= 0 ? word : Number(value);
    if (!Number.isFinite(n) || (def.choice && (n < 0 || n >= (def.choices?.length ?? def.max + 1)))) {
      throw new Error(def.choices ? `${def.name} is one of: ${def.choices.join(', ')}` : `${def.name} takes a number${def.unit ? ` in ${def.unit}` : ''}`);
    }
    if (!def.choice && (n < def.min || n > def.max)) throw new Error(`${def.name}: ${n} is outside ${def.min}..${def.max}${def.unit ? ` ${def.unit}` : ''}`);
    const wire = fxToWire(def, n);
    if (def.choice) this.client!.send(address, wire);
    else this.client!.sendFloat(address, wire);
    await new Promise((r) => setTimeout(r, 50));
    return this.getParameter(address);
  }

  private async fxParamAt(slot: number, index: number, address: string): Promise<FxParamDef> {
    this.ensureConnected();
    const type = String((await super.getParameter(`/fx/${slot}/type`)).value);
    this.fxTypes.set(slot, type);
    const def = fxParam(type, index);
    if (!def) throw new Error(`${address}: the ${type} effect in FX ${slot} has no parameter ${index}`);
    return def;
  }

  /**
   * An echo of /fx/N/par/NN is a 0..1 position on the scale of the effect slot N holds: read in that effect's units, as
   * getParameter does, not through the catalogue's placeholder range (which made "+700000" of it and logged the tool's
   * own write as an outside change). Dropped while the slot's effect is unknown: no value beats a wrong one.
   */
  protected override decodeUpdate(address: string, raw: number | string, meta: ParameterMetadata): ParameterValue | null {
    const type = FX_TYPE.exec(address);
    if (type) {
      const pv = super.decodeUpdate(address, raw, meta);
      if (pv) this.fxTypes.set(Number(type[1]), String(pv.value));
      return pv;
    }
    const fx = FX_PAR.exec(address);
    if (!fx) return super.decodeUpdate(address, raw, meta);
    const effect = this.fxTypes.get(Number(fx[1]));
    const def = effect === undefined ? undefined : fxParam(effect, Number(fx[2]));
    if (!def || typeof raw !== 'number' || Number.isNaN(raw)) return null;
    const value = fxFromWire(def, raw);
    return { address, value: def.choice ? def.choices?.[value] ?? value : value, displayValue: fxDisplay(def, value) };
  }

  /** A full read also says which effect each slot holds. */
  override async getSnapshotScn(section?: string): Promise<string[]> {
    const before = new Map(this.fxTypes);
    const lines = await super.getSnapshotScn(section);
    this.noteFxTypes(lines, before);
    return lines;
  }

  override async readNodes(nodes: string[]): Promise<NodesRead> {
    const before = new Map(this.fxTypes);
    const read = await super.readNodes(nodes);
    this.noteFxTypes(read.lines, before);
    return read;
  }

  override async getSnapshotScnNodes(nodes: string[]): Promise<string[]> {
    const before = new Map(this.fxTypes);
    const lines = await super.getSnapshotScnNodes(nodes);
    this.noteFxTypes(lines, before);
    return lines;
  }

  /** What a read or a push says each slot holds; one whose effect changed since `before`, as it began, keeps the newer. */
  private noteFxTypes(lines: string[], before: Map<number, string>): void {
    for (const line of lines) {
      const m = /^\/fx\/([1-4]) (\S+)/.exec(line);
      const slot = Number(m?.[1]);
      if (m && this.fxTypes.get(slot) === before.get(slot)) this.fxTypes.set(slot, m[2]!);
    }
  }

  /**
   * Not as `/` set-node lines: an XR18 on firmware 1.26 ignored all 238 of a console setup while single writes
   * worked (docs/tasks/xair-scene-writes-silently-ignored.md). Each field of each line goes as its own typed
   * message, as setParameter sends it, paced in batches. Nothing is read back here: applyScene reads the nodes
   * afterwards and says what didn't take.
   */
  override async pushSnapshotScn(lines: string[]): Promise<void> {
    this.ensureConnected();
    const before = new Map(this.fxTypes);
    const schema = getSceneSchema('xair');
    const scene = parseScene(lines);
    const fxTypes = new Map<number, string>();
    const skipped: string[] = [];
    let sent = 0;
    // An effect's type before its parameters: a type sent after them resets them to the new effect's defaults.
    const ordered = [...scene].sort(([a], [b]) => Number(/^\/fx\/\d\/par$/.test(a)) - Number(/^\/fx\/\d\/par$/.test(b)));
    for (const [node, values] of ordered) {
      for (let index = 0; index < values.length; index++) {
        const address = schema.fieldAddress(node, index, values.length);
        const meta = schema.meta(address);
        if (!meta || meta.readonly || meta.confirm) {
          skipped.push(address);
          continue;
        }
        try {
          const fx = FX_PAR.exec(address);
          if (fx) await this.sendFxToken(Number(fx[1]), Number(fx[2]), values[index]!, fxTypes, scene);
          else this.sendWire(address, humanToWireValue(scnTokenToHuman(values[index]!, meta), meta), meta);
        } catch (err) {
          skipped.push(`${address} (${err instanceof Error ? err.message : String(err)})`);
          continue;
        }
        if (++sent % SCENE_WRITE_BATCH === 0) await new Promise((r) => setTimeout(r, SCENE_WRITE_PAUSE_MS));
      }
    }
    await new Promise((r) => setTimeout(r, SCENE_SETTLE_MS));
    this.noteFxTypes(lines, before);
    if (skipped.length > 0) logger.warn('Scene fields not written', { count: skipped.length, fields: skipped.slice(0, 20) });
    logger.info('Snapshot pushed', { lines: scene.size, messages: sent });
  }

  /** An effect parameter from a scene token ("3k07", "1/4"), on the scale of the effect the slot has (or gets in this push). */
  private async sendFxToken(slot: number, index: number, token: string, types: Map<number, string>, scene: Map<string, string[]>): Promise<void> {
    let type = types.get(slot) ?? scene.get(`/fx/${slot}`)?.[0];
    if (type === undefined) type = String((await super.getParameter(`/fx/${slot}/type`)).value);
    types.set(slot, type);
    const def = fxParam(type, index);
    // The effect has fewer parameters (the mixer's line pads them), or none known here: skipped, said in the log.
    if (!def) throw new Error(`the ${type} effect has no parameter ${index} here`);
    const value = fxFromToken(def, token);
    if (value === undefined) throw new Error(`"${token}" is not a value of ${def.name}`);
    const address = `/fx/${slot}/par/${pad2(index)}`;
    const wire = fxToWire(def, value);
    if (def.choice) this.client!.send(address, wire);
    else this.client!.sendFloat(address, wire);
  }

  /** Points the RTA at a strip, after its EQ (/-stat/rta/source and /-stat/rta/pos). */
  override async setRtaSource(stripId: string): Promise<boolean> {
    const source = xairRtaSource(stripId);
    if (!source) return false;
    await this.setParameter('/-stat/rta/source', source);
    await this.setParameter('/-stat/rta/pos', 'POST');
    return true;
  }

  /** X-Air RTA is on /meters/4 (100 bins), not /meters/15 like X32 */
  protected override getRtaAddress(): string {
    return '/meters/4';
  }
}

/** The X-Air RTA source naming a strip path (`ch/03` → Ch03, `rtn/2` → Fx2, `lr` → LR); null for one it can't measure. */
function xairRtaSource(stripId: string): string | null {
  const [kind, number] = stripId.split('/');
  const n = Number(number);
  if (kind === 'ch') return `Ch${pad2(n)}`;
  if (kind === 'rtn') return number === 'aux' ? 'Aux' : `Fx${n}`;
  if (kind === 'bus') return `Bus${n}`;
  if (kind === 'fxsend') return `Send${n}`;
  if (kind === 'lr') return 'LR';
  return null;
}
