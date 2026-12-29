// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ConnectionConfig, ParameterValue, SetOptions } from '../../device/device-driver.js';
import { assertWritable } from '../../device/write-guard.js';
import { X32Driver } from '../x32/x32-driver.js';
import { getX32MeterBanks } from '../x32/x32-meters.js';
import { MockFeedbackLoop, PRACTICE_MIC, powerSumDb } from './mock-feedback.js';
import { simulateBanks } from './mock-meters.js';
import { simulateRta } from './mock-rta.js';
import { getSceneSchema } from '../../scene/scene-schema.js';
import { humanToScnToken, parseScene, sceneToLines, scnTokenToHuman } from '../../scene/scn-format.js';
import { humanToWireValue, wireToHumanValue, formatDisplayValue } from '../shared/conversions.js';
import { SOLO_SWITCH_NODE, buildDemoScene } from './mock-scene.js';
import type { SceneStore, SceneStores } from './scene-store.js';
import type { NodesRead } from '../../osc/osc-client.js';

/** How often the shared scene is read for changes. */
const SCENE_INTERVAL_MS = 100;
/** How long pointing the analyser takes (an X Air: about 100 ms). */
const RTA_POINT_MS = 120;
/** How often meters and the analyser move while someone watches them, like a console's 20 Hz. */
const METER_INTERVAL_MS = 50;

/**
 * An offline X32 for development and demos, never on the network. Its scene is kept by `stores` under the name
 * given as the IP (e.g. "demo"): in a file, every process opening it (one MCP server per coding agent, plus the
 * desktop app) sees the same mixer; in memory, in a browser.
 */
export class MockDriver extends X32Driver {
  override readonly deviceType: string = 'mock';
  private store: SceneStore | null = null;
  private sceneTimer: ReturnType<typeof setInterval> | null = null;
  private meterTimer: ReturnType<typeof setInterval> | null = null;
  private rtaTimer: ReturnType<typeof setInterval> | null = null;
  private rtaSource = 'main/st';
  /** The practice room: the open mic rings when its wedge or the mains are pushed too far. */
  private readonly room = new MockFeedbackLoop();
  private lastScene: Map<string, string[]> | null = null;
  /** The scene as this driver last read or wrote it, and its store's stamp then: read again only once it changes. */
  private scene: Map<string, string[]> | null = null;
  private sceneStamp = '';
  /**
   * Write batches open: a batch's first write reaches the file at once (a practice mixer that can't keep
   * what it is sent refuses that write, as a desk does), the rest once, when the last batch ends.
   */
  private batches = 0;
  private batchSaved = false;
  /** `scene` holds a batch's writes the file doesn't have yet. */
  private unsaved = false;

  constructor(private readonly stores: SceneStores) {
    super();
  }

  override async connect(config: ConnectionConfig): Promise<void> {
    const name = config.ip.replace(/[^a-zA-Z0-9_-]/g, '_') || 'demo';
    this.store = this.stores(name);
    this.scene = null;
    this.unsaved = false;
    if (!this.store.read()) this.writeScene(buildDemoScene());
    else this.addMissingNodes();
    this.connected = true;
  }

  override async disconnect(): Promise<void> {
    this.stopMonitoring();
    this.saveBatch();
    this.connected = false;
  }

  override isConnected(): boolean {
    return this.connected;
  }

  override async getInfo(): Promise<Record<string, string>> {
    return { serverVersion: 'mock', serverName: 'Mock X32', consoleModel: 'X32 (mock)', consoleVersion: '4.06' };
  }

  override async getParameter(address: string): Promise<ParameterValue> {
    this.ensureConnected();
    const meta = this.findParameter(address);
    const { node, index } = this.locate(address);
    const token = this.readScene().get(node)?.[index];
    if (token === undefined) throw new Error(`No value for ${address}`);
    const value = scnTokenToHuman(token, meta);
    return { address, value, displayValue: formatDisplayValue(value, meta) };
  }

  override async setParameter(address: string, value: string | number, options?: SetOptions): Promise<ParameterValue> {
    this.ensureConnected();
    const meta = this.findParameter(address);
    assertWritable(meta, options);
    const canonical = wireToHumanValue(humanToWireValue(value, meta), meta);
    const { node, index } = this.locate(address);
    const scene = new Map(this.readScene());
    const values = scene.get(node);
    if (!values) throw new Error(`Unknown node ${node}`);
    scene.set(node, values.with(index, humanToScnToken(canonical, meta)));
    this.changeScene(scene);
    return this.getParameter(address);
  }

  override async getSnapshotScn(section?: string): Promise<string[]> {
    this.ensureConnected();
    // Like a real mixer's scene, it leaves the solo switches out: restoring a scene never solos anything.
    const lines = sceneToLines(this.readScene()).filter((line) => !line.startsWith(`/${SOLO_SWITCH_NODE}`));
    if (!section) return lines;
    const prefix = '/' + section.replace(/^\//, '');
    return lines.filter((line) => line.startsWith(prefix));
  }

  /** Never on a network: its changes are always heard. */
  override async listen(): Promise<void> {}

  override async readNodes(nodes: string[]): Promise<NodesRead> {
    return { lines: await this.getSnapshotScnNodes(nodes), isWhole: true };
  }

  override async getSnapshotScnNodes(nodes: string[]): Promise<string[]> {
    this.ensureConnected();
    const wanted = new Set(nodes);
    return sceneToLines(this.readScene()).filter((line) => wanted.has(line.split(' ', 1)[0]!));
  }

  override async pushSnapshotScn(lines: string[]): Promise<void> {
    this.ensureConnected();
    const scene = new Map(this.readScene());
    for (const [node, values] of parseScene(lines)) scene.set(node, values);
    this.changeScene(scene);
  }

  /** The writes `run` makes reach the scene file in two writes, its first and when it ends (a setup's hundreds, not one file write each). */
  override async writeBatch<T>(run: () => Promise<T>): Promise<T> {
    if (this.batches++ === 0) this.batchSaved = false;
    try {
      return await run();
    } finally {
      this.batches--;
      if (this.batches === 0) this.saveBatch();
    }
  }

  /** Reports every value that changes in the shared scene (from any process), like /xremote on a real mixer. */
  override startMonitoring(onChange?: (param: ParameterValue) => void): () => void {
    this.ensureConnected();
    this.stopMonitoring();
    this.onChangeCallback = onChange ?? null;
    // Like a mixer, it reports every change from the moment it is subscribed to, not from its first tick.
    try { this.lastScene = this.readScene(); } catch { /* the first tick reads it */ }
    this.sceneTimer = setInterval(() => this.tick(), SCENE_INTERVAL_MS);
    this.sceneTimer.unref?.(); // a browser's timers have none
    return () => this.stopMonitoring();
  }

  override stopMonitoring(): void {
    if (this.sceneTimer) clearInterval(this.sceneTimer);
    this.sceneTimer = null;
    this.stopMeters();
    this.stopRta();
    this.onChangeCallback = null;
    this.lastScene = null;
  }

  /** Plausible moving levels, only while someone watches them: named, unmuted strips carry signal scaled by their fader. */
  override startMeters(): void {
    this.ensureConnected();
    this.stopMeters();
    this.meterTimer = setInterval(() => this.withScene((scene) => {
      const rings = this.room.rings(scene, Date.now());
      const ringing = new Map(rings.length > 0 ? [[PRACTICE_MIC, powerSumDb(rings.map((r) => r.db))]] : []);
      for (const [address, bank] of simulateBanks(scene, getX32MeterBanks(), Date.now() / 1000, ringing)) {
        this.meterState.update(address, bank);
      }
    }), METER_INTERVAL_MS);
    this.meterTimer.unref?.(); // a browser's timers have none
  }

  override stopMeters(): void {
    if (this.meterTimer) clearInterval(this.meterTimer);
    this.meterTimer = null;
    this.meterState.clear();
  }

  override get isMetering(): boolean {
    return this.meterTimer !== null;
  }

  /** An analyser of the strip it points at, after its EQ, shaped by the strip's name. */
  override startRta(): void {
    this.ensureConnected();
    this.stopRta();
    this.rtaTimer = setInterval(() => this.withScene((scene) => {
      const rings = this.room.rings(scene, Date.now());
      this.rtaState.update(simulateRta(scene, this.rtaSource, Date.now() / 1000, this.rtaSource === PRACTICE_MIC ? rings : []));
    }), METER_INTERVAL_MS);
    this.rtaTimer.unref?.(); // a browser's timers have none
  }

  override stopRta(): void {
    if (this.rtaTimer) clearInterval(this.rtaTimer);
    this.rtaTimer = null;
    this.rtaState.clear();
  }

  override get isRtaActive(): boolean {
    return this.rtaTimer !== null;
  }

  override get hasRta(): boolean {
    return true;
  }

  /** Points the analyser after as long as an X Air takes to answer its two writes, so callers meet the same wait. */
  override async setRtaSource(stripId: string): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, RTA_POINT_MS));
    this.rtaSource = stripId;
    return true;
  }

  /** Runs with the scene as it is now, this driver's last write included. */
  private withScene(use: (scene: Map<string, string[]>) => void): void {
    let scene: Map<string, string[]>;
    try { scene = this.readScene(); } catch { return; }
    use(scene);
  }

  private tick(): void {
    let scene: Map<string, string[]>;
    try { scene = this.readScene(); } catch { return; }
    if (scene !== this.lastScene) this.reportChanges(scene);
  }

  private reportChanges(scene: Map<string, string[]>): void {
    const before = this.lastScene;
    this.lastScene = scene;
    if (!before || !this.onChangeCallback) return;
    const schema = getSceneSchema('x32');
    for (const [node, values] of scene) {
      const old = before.get(node);
      values.forEach((token, index) => {
        if (old?.[index] === token) return;
        const address = schema.fieldAddress(node, index, values.length);
        const meta = schema.meta(address);
        if (!meta) return;
        const value = scnTokenToHuman(token, meta);
        this.onChangeCallback?.({ address, value, displayValue: formatDisplayValue(value, meta) });
      });
    }
  }

  protected override ensureConnected(): void {
    if (!this.connected) throw new Error('Not connected to device');
  }

  /**
   * A scene saved by an older version lacks newer nodes (e.g. routing) or fields (e.g. output sources), or holds
   * a placeholder where a number belongs or a number where an enum belongs: those get the demo's values.
   */
  private addMissingNodes(): void {
    const scene = new Map(this.readScene());
    const schema = getSceneSchema('x32');
    let added = false;
    for (const [node, demo] of parseScene(buildDemoScene())) {
      const read = scene.get(node);
      if (!read) {
        scene.set(node, demo);
        added = true;
        continue;
      }
      const values = [...read];
      scene.set(node, values);
      schema.fieldNames(node).forEach((field, i) => {
        const meta = schema.meta(field ? `${node}/${field}` : node);
        const numeric = meta && ['int', 'linf', 'logf', 'level'].includes(meta.type.kind);
        const token = values[i];
        const human = token === undefined || !meta ? undefined : scnTokenToHuman(token, meta);
        // An older scene's field order can leave a number in an enum (an output's tap where its source was).
        const broken = token === undefined
          || (numeric && !Number.isFinite(Number(human)))
          || (meta?.type.kind === 'enum' && /^\d+$/.test(token) && !meta.type.values.includes(String(human)));
        if (!broken || demo[i] === undefined) return;
        values[i] = demo[i];
        added = true;
      });
    }
    if (added) this.changeScene(scene);
  }

  private locate(address: string): { node: string; index: number } {
    const located = getSceneSchema('x32').locate(address);
    if (!located) throw new Error(`Unknown parameter: ${address}`);
    return located;
  }

  /**
   * The scene, read from its file only when another process (or a person) changed it since: a write batch's
   * changes, not yet saved, win. Never changed in place: a change is a new scene, so monitoring tells them apart.
   */
  private readScene(): Map<string, string[]> {
    if (this.unsaved && this.scene) return this.scene;
    const store = this.connectedStore();
    const stamp = store.stamp();
    if (this.scene && stamp === this.sceneStamp) return this.scene;
    const lines = store.read();
    if (!lines) throw new Error('The practice mixer has no scene yet');
    this.scene = parseScene(lines);
    this.sceneStamp = stamp;
    return this.scene;
  }

  /** Makes `scene` the console's: saved now (throws, and keeps the old one, when it can't be), or when the write batch ends. */
  private changeScene(scene: Map<string, string[]>): void {
    if (this.batches > 0 && this.batchSaved) {
      this.scene = scene;
      this.unsaved = true;
      return;
    }
    this.saveScene(scene);
    this.batchSaved = true;
  }

  private saveScene(scene: Map<string, string[]>): void {
    this.writeScene(sceneToLines(scene));
    this.scene = scene;
    this.sceneStamp = this.connectedStore().stamp();
    this.unsaved = false;
  }

  /** Saves a batch's writes; when they can't be, forgets them, so the scene is read from its file again. */
  private saveBatch(): void {
    if (!this.unsaved || !this.scene) return;
    try {
      this.saveScene(this.scene);
    } catch (error) {
      this.scene = null;
      this.unsaved = false;
      throw error;
    }
  }

  private writeScene(lines: string[]): void {
    this.connectedStore().write(lines);
  }

  private connectedStore(): SceneStore {
    if (!this.store) throw new Error('The practice mixer is not connected');
    return this.store;
  }
}
