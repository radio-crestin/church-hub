// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ConnectionConfig, DeviceDriver, ParameterMetadata, ParameterValue, SetOptions } from '../../device/device-driver.js';
import { assertWritable } from '../../device/write-guard.js';
import { DeviceState } from '../../device/device-state.js';
import { MeterState } from '../../device/meter-state.js';
import { RtaState } from '../../device/rta-state.js';
import { type NodesRead, OscClient } from '../../osc/osc-client.js';
import { OscMonitor } from '../shared/monitor.js';
import { humanToWireValue, wireToHumanValue, formatDisplayValue } from '../shared/conversions.js';
import { getX32Parameters } from './x32-parameters.js';
import { getX32NodePaths } from './x32-nodes.js';
import { getX32MeterBanks, getX32MeterAddresses, parseMeterBlob, buildMeterBankData, parseXairMeterBlob, buildXairMeterBankData } from './x32-meters.js';
import type { MeterBankDef } from './x32-meters.js';
import { X32_PORT } from './x32-constants.js';
import { logger } from '../../logger.js';

/** After a scene push, before its read-back. */
export const SCENE_SETTLE_MS = 50;

export class X32Driver implements DeviceDriver {
  readonly deviceType: string = 'x32';
  protected client: OscClient | null = null;
  protected state = new DeviceState();
  readonly meterState = new MeterState();
  readonly rtaState = new RtaState();
  protected monitor = new OscMonitor();
  protected connected = false;
  protected onChangeCallback: ((param: ParameterValue) => void) | null = null;
  private meterBanks: MeterBankDef[] = [];

  protected getDefaultPort(): number {
    return X32_PORT;
  }

  protected getParameters(): ParameterMetadata[] {
    return getX32Parameters();
  }

  protected getNodePaths(): string[] {
    return getX32NodePaths();
  }

  protected getMeterBanks(): MeterBankDef[] {
    return getX32MeterBanks();
  }

  protected getMeterAddresses(): string[] {
    return getX32MeterAddresses();
  }

  /** The console's other meter banks (X-Air: inputs, effects, outputs, automix, DCAs), streamed only while watched. */
  protected getConsoleMeterBanks(): MeterBankDef[] {
    return [];
  }

  protected getProtocol(): 'x32' | 'xair' {
    return 'x32';
  }

  protected getRtaAddress(): string {
    return '/meters/15'; // the RTA: 100 bands
  }

  async connect(config: ConnectionConfig): Promise<void> {
    const port = config.port || this.getDefaultPort();
    this.client = new OscClient(config.ip, port);
    await this.client.bind();

    try {
      const info = await this.client.request('/info', 3000);
      logger.info('Connected to device', { address: '/info', args: info.args.map(String) });
    } catch {
      logger.warn('Device did not respond to /info, continuing anyway');
    }

    this.connected = true;
  }

  async disconnect(): Promise<void> {
    this.stopMonitoring();
    this.client?.close();
    this.client = null;
    this.state.clear();
    this.connected = false;
  }

  isConnected(): boolean {
    return this.connected && this.client !== null;
  }

  async getInfo(): Promise<Record<string, string>> {
    this.ensureConnected();
    try {
      const { message: msg } = await this.client!.ask('/info');
      const [serverVersion, serverName, consoleModel, consoleVersion] = msg.args.map(String) as [string, string, string, string];
      return { serverVersion, serverName, consoleModel, consoleVersion };
    } catch {
      return { error: 'Could not get device info' };
    }
  }

  listParameters(section?: string): ParameterMetadata[] {
    const params = this.getParameters();
    if (!section) return params;
    return params.filter((p) => p.section.startsWith(section) || p.address.startsWith('/' + section));
  }

  async getParameter(address: string): Promise<ParameterValue> {
    this.ensureConnected();
    const meta = this.findParameter(address);

    const msg = await this.client!.request(address, 3000);
    const rawValue = msg.args[0];
    if (rawValue === undefined) {
      throw new Error(`No value returned for ${address}`);
    }

    const humanValue = wireToHumanValue(rawValue as number | string, meta);
    const pv: ParameterValue = {
      address,
      value: humanValue,
      displayValue: formatDisplayValue(humanValue, meta),
    };

    this.state.set(address, pv);
    return pv;
  }

  async setParameter(address: string, value: string | number, options?: SetOptions): Promise<ParameterValue> {
    this.ensureConnected();
    const meta = this.findParameter(address);
    assertWritable(meta, options);

    this.sendWire(address, humanToWireValue(value, meta), meta);

    // A command has no value to read back.
    if (meta.confirm) return { address, value, displayValue: String(value) };
    // Read back to confirm
    await new Promise((r) => setTimeout(r, 50));
    return this.getParameter(address);
  }

  /** Each write goes out as it is made: a console has nothing to gather them in. */
  async writeBatch<T>(run: () => Promise<T>): Promise<T> {
    return run();
  }

  /** One OSC message with the argument type the mixer expects: ,i for choices and counts, ,f for levels, ,s for text. */
  protected sendWire(address: string, wireValue: string | number, meta: ParameterMetadata): void {
    if (typeof wireValue === 'string') {
      this.client!.send(address, wireValue);
    } else if (meta.type.kind === 'int' || meta.type.kind === 'enum' || meta.type.kind === 'bitmap') {
      this.client!.send(address, Math.round(wireValue));
    } else {
      this.client!.sendFloat(address, wireValue);
    }
  }

  /**
   * Fast snapshot using /node burst.
   * Returns raw .scn format lines (native format).
   */
  async getSnapshotScn(section?: string): Promise<string[]> {
    this.ensureConnected();
    let nodePaths = this.getNodePaths();

    if (section) {
      nodePaths = nodePaths.filter((p) => p.startsWith(section));
    }

    const results = await this.client!.nodesBurst(nodePaths, 2, 15000);
    // On a busy network (an XR18 polled by X-Air Edit and the app too) a burst lost 20-50 of 693 nodes, silently: a
    // backup, a diff or an undo built on that read was missing them (OSC-057). Ask again for those that didn't answer.
    const missing = await this.readMissing(nodePaths, results);
    if (missing.length > 0) logger.warn('Scene read incomplete', { missing: missing.length, nodes: missing.slice(0, 20) });
    const lines: string[] = [];

    // Maintain order from nodePaths
    for (const nodePath of nodePaths) {
      const line = results.get('/' + nodePath);
      if (line) lines.push(line.replace(/\n+$/, ''));
    }

    logger.info('Snapshot taken', { nodes: nodePaths.length, received: lines.length });
    return lines;
  }

  /** Asks again, slower, for the nodes a burst lost; returns those that never answered. */
  private async readMissing(paths: string[], results: Map<string, string>, tries = 2): Promise<string[]> {
    let missing = paths.filter((p) => !results.has('/' + p));
    for (let i = 0; i < tries && missing.length > 0; i++) {
      for (const [node, line] of await this.client!.nodesBurst(missing, 5, 5000)) results.set(node, line);
      missing = missing.filter((p) => !results.has('/' + p));
    }
    return missing;
  }

  async readNodes(nodes: string[]): Promise<NodesRead> {
    this.ensureConnected();
    return this.client!.readNodes(nodes.map((node) => node.replace(/^\//, '')));
  }

  async getSnapshotScnNodes(nodes: string[]): Promise<string[]> {
    this.ensureConnected();
    const paths = nodes.map((node) => node.replace(/^\//, ''));
    const results = await this.client!.nodesBurst(paths, 2, 5000);
    await this.readMissing(paths, results, 1);
    return paths.flatMap((p) => {
      const line = results.get('/' + p);
      return line ? [line.replace(/\n+$/, '')] : [];
    });
  }

  /**
   * Push a .scn snapshot to the device.
   * Each line is sent as a "/" set-node command.
   */
  async pushSnapshotScn(lines: string[]): Promise<void> {
    this.ensureConnected();

    for (const line of lines) {
      if (!line.startsWith('/') || line.trim().length === 0) continue;
      // Send as "/" command with the full line as string arg
      this.client!.send('/', line);
      // Small delay to not overwhelm the device
      await new Promise((r) => setTimeout(r, 2));
    }
    // Let the mixer take the last lines before anyone reads them back.
    await new Promise((r) => setTimeout(r, SCENE_SETTLE_MS));

    logger.info('Snapshot pushed', { lines: lines.length });
  }

  async getSnapshot(section?: string): Promise<ParameterValue[]> {
    const lines = await this.getSnapshotScn(section);
    return lines.map((line) => {
      const spaceIdx = line.indexOf(' ');
      const address = spaceIdx > 0 ? line.substring(0, spaceIdx) : line;
      const values = spaceIdx > 0 ? line.substring(spaceIdx + 1) : '';
      return { address, value: values, displayValue: values };
    });
  }

  async pushSnapshot(values: Array<{ address: string; value: string | number }>): Promise<void> {
    this.ensureConnected();
    const BATCH_SIZE = 8;

    for (let i = 0; i < values.length; i += BATCH_SIZE) {
      const batch = values.slice(i, i + BATCH_SIZE);
      await Promise.allSettled(
        batch.map(({ address, value }) =>
          this.setParameter(address, value).catch((err) => {
            logger.warn(`Failed to set ${address}: ${err}`);
          }),
        ),
      );
    }
  }

  startMonitoring(onChange: (param: ParameterValue) => void): () => void {
    this.ensureConnected();
    this.onChangeCallback = onChange;
    this.meterBanks = [...this.getMeterBanks(), ...this.getConsoleMeterBanks()];

    const meterBankMap = new Map<string, MeterBankDef>();
    for (const bank of this.meterBanks) {
      meterBankMap.set(bank.address, bank);
    }

    const rtaAddress = this.getRtaAddress();

    this.monitor.start(this.client!, (message) => {
      // An X Air answers a meter subscription under its name as given: `meters/1`, with no leading slash.
      const msg = message.address.startsWith('meters/') ? { ...message, address: `/${message.address}` } : message;
      if (!msg.address.startsWith('/')) return;

      // Handle RTA data (frequency bins)
      if (msg.address === rtaAddress && msg.args.length > 0 && Buffer.isBuffer(msg.args[0])) {
        const blob = msg.args[0] as Buffer;
        const bins = this.parseRtaBlob(blob);
        if (bins.length > 0) {
          this.rtaState.update(bins);
        }
        return;
      }

      // Handle meter data (blob responses)
      const meterBank = meterBankMap.get(msg.address);
      if (meterBank && msg.args.length > 0 && Buffer.isBuffer(msg.args[0])) {
        const blob = msg.args[0] as Buffer;
        if (this.getProtocol() === 'xair') {
          const parsed = parseXairMeterBlob(blob);
          if (parsed.length > 0) {
            this.meterState.update(msg.address, buildXairMeterBankData(meterBank, parsed));
          }
        } else {
          const rawValues = parseMeterBlob(blob);
          if (rawValues.length > 0) {
            this.meterState.update(msg.address, buildMeterBankData(meterBank, rawValues));
          }
        }
        return;
      }

      // Handle parameter changes (existing logic)
      const meta = this.parameterIndex().get(msg.address);
      if (!meta || msg.args.length === 0) return;

      const pv = this.decodeUpdate(msg.address, msg.args[0] as number | string, meta);
      if (!pv) return;
      this.state.set(msg.address, pv);
      this.onChangeCallback?.(pv);
    }, {
      protocol: this.getProtocol(),
    });

    return () => this.stopMonitoring();
  }

  /** Asks for the mixer's changes until it surely heard: the question after it was answered at once. */
  async listen(): Promise<void> {
    this.ensureConnected();
    let isHeard = false;
    while (!isHeard) {
      this.monitor.follow(this.client!);
      isHeard = (await this.client!.ask('/info')).isFirst;
    }
  }

  stopMonitoring(): void {
    this.monitor.stop();
    this.meterState.clear();
    this.rtaState.clear();
    this.onChangeCallback = null;
  }

  /** Streams the level and gain-reduction meters, only while someone watches them (CH-259). */
  startMeters(): void {
    this.ensureConnected();
    this.monitor.startMeters(this.client!, this.getMeterAddresses());
  }

  stopMeters(): void {
    this.monitor.stopMeters();
    this.meterState.clear();
  }

  get isMetering(): boolean {
    return this.monitor.isMetering;
  }

  /** Whether the console has meter banks beyond the strips' levels (getConsoleMeterBanks). */
  get hasConsoleMeters(): boolean {
    return this.getConsoleMeterBanks().length > 0;
  }

  /** The addresses of the banks that carry the strips' levels and reductions: each comes on its own. */
  get levelMeterAddresses(): string[] {
    return this.getMeterAddresses();
  }

  /** The addresses of the console's other meter banks, so their updates can be told from the strips' levels. */
  get consoleMeterAddresses(): string[] {
    return this.getConsoleMeterBanks().map((bank) => bank.address);
  }

  /** Streams the console's other meter banks, only while someone watches them (CH-259). */
  startConsoleMeters(): void {
    this.ensureConnected();
    this.monitor.startConsoleMeters(this.client!, this.consoleMeterAddresses);
  }

  stopConsoleMeters(): void {
    this.monitor.stopConsoleMeters();
    for (const address of this.consoleMeterAddresses) this.meterState.delete(address);
  }

  get isConsoleMetering(): boolean {
    return this.monitor.isConsoleMetering;
  }

  /** Whether the console has a real-time analyser. */
  get hasRta(): boolean {
    return this.getRtaAddress() !== '';
  }

  /**
   * Points the analyser at a strip (`ch/01`), after its EQ; false when this
   * console can't be pointed from here (the X32 measures its own RTA source).
   */
  async setRtaSource(_stripId: string): Promise<boolean> {
    return false;
  }

  /** Start subscribing to RTA frequency data (no-op if device lacks RTA) */
  startRta(): void {
    this.ensureConnected();
    const addr = this.getRtaAddress();
    if (!addr) return;
    this.monitor.startRta(this.client!, addr);
  }

  /** Stop RTA subscription */
  stopRta(): void {
    this.monitor.stopRta();
    this.rtaState.clear();
  }

  get isRtaActive(): boolean {
    return this.monitor.isRtaActive;
  }

  /** A value the mixer reported, in human units through the catalogue; null drops it (X-Air: an effect parameter of an unknown effect). */
  protected decodeUpdate(address: string, raw: number | string, meta: ParameterMetadata): ParameterValue | null {
    const value = wireToHumanValue(raw, meta);
    return { address, value, displayValue: formatDisplayValue(value, meta) };
  }

  /**
   * The analyser's bands in dB. Both consoles send int16 LE dB × 256 (-128 dB
   * is silence): X32 /meters/15 counts 32-bit words of two bands each (50, so
   * 100 bands), X-Air /meters/4 counts the bands.
   */
  protected parseRtaBlob(blob: Buffer): number[] {
    if (blob.length < 4) return [];
    const count = blob.readInt32LE(0);
    if (count <= 0 || count > 1024) return [];
    const bands = this.getProtocol() === 'xair' ? count : count * 2;
    const bins: number[] = [];
    for (let offset = 4; bins.length < bands && offset + 1 < blob.length; offset += 2) {
      bins.push(Math.max(-120, blob.readInt16LE(offset) / 256));
    }
    return bins;
  }

  protected ensureConnected(): void {
    if (!this.connected || !this.client) {
      throw new Error('Not connected to device');
    }
  }

  private paramIndex: Map<string, ParameterMetadata> | null = null;

  /** Every parameter by its address: a lookup per OSC message, not a scan of thousands. */
  protected parameterIndex(): Map<string, ParameterMetadata> {
    this.paramIndex ??= new Map(this.getParameters().map((p) => [p.address, p]));
    return this.paramIndex;
  }

  protected findParameter(address: string): ParameterMetadata {
    const meta = this.parameterIndex().get(address);
    if (!meta) {
      throw new Error(`Unknown parameter: ${address}`);
    }
    return meta;
  }
}
