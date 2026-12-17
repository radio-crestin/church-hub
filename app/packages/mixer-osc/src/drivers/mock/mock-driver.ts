// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ConnectionConfig, ParameterValue, SetOptions } from '../../device/device-driver.js';
import { assertWritable } from '../../device/write-guard.js';
import { X32Driver } from '../x32/x32-driver.js';
import { getX32MeterBanks } from '../x32/x32-meters.js';
import { getSceneSchema } from '../../scene/scene-schema.js';
import { humanToScnToken, parseScene, sceneToLines, scnTokenToHuman } from '../../scene/scn-format.js';
import { humanToWireValue, wireToHumanValue, formatDisplayValue } from '../shared/conversions.js';
import { buildDemoScene } from './mock-scene.js';
import type { SceneStore, SceneStores } from './scene-store.js';

const METER_INTERVAL_MS = 100;

/**
 * An offline X32 for development and demos, never on the network. Its scene is kept by `stores` under the name
 * given as the IP (e.g. "demo"): in a file, every process opening it sees the same mixer (Church Hub's change
 * tracking tests write it as "another app"); in memory, in a browser.
 */
export class MockDriver extends X32Driver {
  override readonly deviceType: string = 'mock';
  private store: SceneStore | null = null;
  private meterTimer: ReturnType<typeof setInterval> | null = null;
  private lastScene: Map<string, string[]> | null = null;

  constructor(private readonly stores: SceneStores) {
    super();
  }

  override async connect(config: ConnectionConfig): Promise<void> {
    const name = config.ip.replace(/[^a-zA-Z0-9_-]/g, '_') || 'demo';
    this.store = this.stores(name);
    if (!this.store.read()) this.writeScene(buildDemoScene());
    else this.addMissingNodes();
    this.connected = true;
  }

  override async disconnect(): Promise<void> {
    this.stopMonitoring();
    this.connected = false;
  }

  override isConnected(): boolean {
    return this.connected;
  }

  override async getInfo(): Promise<Record<string, string>> {
    return { serverVersion: 'mock', serverName: 'Demo X32', consoleModel: 'X32 (demo)', consoleVersion: '4.06' };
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
    const scene = this.readScene();
    const values = scene.get(node);
    if (!values) throw new Error(`Unknown node ${node}`);
    values[index] = humanToScnToken(canonical, meta);
    this.writeScene(sceneToLines(scene));
    return this.getParameter(address);
  }

  override async getSnapshotScn(section?: string): Promise<string[]> {
    this.ensureConnected();
    const lines = sceneToLines(this.readScene());
    if (!section) return lines;
    const prefix = '/' + section.replace(/^\//, '');
    return lines.filter((line) => line.startsWith(prefix));
  }

  override async getSnapshotScnNodes(nodes: string[]): Promise<string[]> {
    this.ensureConnected();
    const wanted = new Set(nodes);
    return sceneToLines(this.readScene()).filter((line) => wanted.has(line.split(' ', 1)[0]!));
  }

  override async pushSnapshotScn(lines: string[]): Promise<void> {
    this.ensureConnected();
    const scene = this.readScene();
    for (const [node, values] of parseScene(lines)) scene.set(node, values);
    this.writeScene(sceneToLines(scene));
  }

  /** Reports every value that changes in the shared scene (from any process), like /xremote on a real mixer. */
  override startMonitoring(onChange?: (param: ParameterValue) => void): () => void {
    this.ensureConnected();
    this.stopMonitoring();
    this.onChangeCallback = onChange ?? null;
    // Like a mixer, it reports every change from the moment it is subscribed to, not from its first tick.
    try { this.lastScene = this.readScene(); } catch { /* the first tick reads it */ }
    this.meterTimer = setInterval(() => this.tick(), METER_INTERVAL_MS);
    // A browser's timers have no unref.
    this.meterTimer.unref?.();
    return () => this.stopMonitoring();
  }

  override stopMonitoring(): void {
    if (this.meterTimer) clearInterval(this.meterTimer);
    this.meterTimer = null;
    this.meterState.clear();
    this.onChangeCallback = null;
    this.lastScene = null;
  }

  private tick(): void {
    let scene: Map<string, string[]>;
    try { scene = this.readScene(); } catch { return; }
    this.reportChanges(scene);
    this.simulateMeters(scene);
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

  override startRta(): void { /* the mock has no RTA */ }
  override stopRta(): void { /* the mock has no RTA */ }

  protected override getRtaAddress(): string {
    return '';
  }

  protected override ensureConnected(): void {
    if (!this.connected) throw new Error('Not connected to device');
  }

  /**
   * A scene saved by an older version lacks newer nodes (e.g. routing) or fields (e.g. output sources), or holds
   * a placeholder where a number belongs: those get the demo's values.
   */
  private addMissingNodes(): void {
    const scene = this.readScene();
    const schema = getSceneSchema('x32');
    let added = false;
    for (const [node, demo] of parseScene(buildDemoScene())) {
      const values = scene.get(node);
      if (!values) {
        scene.set(node, demo);
        added = true;
        continue;
      }
      schema.fieldNames(node).forEach((field, i) => {
        const meta = schema.meta(field ? `${node}/${field}` : node);
        const numeric = meta && ['int', 'linf', 'logf', 'level'].includes(meta.type.kind);
        const broken = values[i] === undefined || (numeric && !Number.isFinite(Number(scnTokenToHuman(values[i], meta))));
        if (!broken || demo[i] === undefined) return;
        values[i] = demo[i];
        added = true;
      });
    }
    if (added) this.writeScene(sceneToLines(scene));
  }

  private locate(address: string): { node: string; index: number } {
    const located = getSceneSchema('x32').locate(address);
    if (!located) throw new Error(`Unknown parameter: ${address}`);
    return located;
  }

  private readScene(): Map<string, string[]> {
    const lines = this.store?.read();
    if (!lines) throw new Error('The demo mixer has no scene yet');
    return parseScene(lines);
  }

  private writeScene(lines: string[]): void {
    if (!this.store) throw new Error('The demo mixer is not connected');
    this.store.write(lines);
  }

  /** Plausible moving levels: named, unmuted strips carry signal scaled by their fader. */
  private simulateMeters(scene: Map<string, string[]>): void {
    const t = Date.now() / 1000;
    for (const bank of getX32MeterBanks()) {
      this.meterState.update(bank.address, {
        name: bank.name,
        channels: bank.channels.map(({ label, category }, i) => {
          const db = simulatedLevel(scene, label, category, t + i * 0.37);
          return { label, category, sample: { db, linear: Math.pow(10, db / 20) } };
        }),
      });
    }
  }
}

function simulatedLevel(scene: Map<string, string[]>, label: string, category: string, t: number): number {
  const strip = label.replace(/^(gate|comp)\//, '').replace(/\/[LR]$/, '');
  const hasName = (scene.get(`/${strip}/config`)?.[0] ?? '""') !== '""';
  const mix = scene.get(`/${strip}/mix`);
  const on = mix?.[0] === 'ON';
  if (!hasName || (category !== 'input' && !on)) return category === 'gate' || category === 'compressor' ? 0 : -90;
  const pulse = Math.max(0, Math.sin(t * 2.3) * 0.5 + Math.sin(t * 5.1) * 0.3 + Math.sin(t * 0.7) * 0.4);
  if (category === 'gate' || category === 'compressor') return -Math.round(pulse * 8 * 10) / 10;
  const fader = category === 'input' ? 0 : Math.max(-60, Number(mix?.[1]) || -60);
  return Math.max(-90, -30 + pulse * 22 + Math.min(0, fader) * 0.6);
}
