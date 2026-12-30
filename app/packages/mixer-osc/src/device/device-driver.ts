// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
export type ParameterType =
  | { kind: 'string' }
  /** `scnIndex`: scenes write the choice as its number (X-Air colours: 6, not CY). */
  | { kind: 'enum'; values: string[]; scnIndex?: boolean }
  /** `scnTokens`: scenes write the word at each index (X-Air output sources: "Bus1", not 26). */
  | { kind: 'int'; min: number; max: number; scnTokens?: string[] }
  | { kind: 'linf'; min: number; max: number; step: number }
  | { kind: 'logf'; min: number; max: number; steps: number }
  | { kind: 'level'; minDb: number; maxDb: number }
  | { kind: 'bitmap'; bits: number };

export interface ParameterMetadata {
  address: string;
  description: string;
  type: ParameterType;
  unit?: string;
  section: string;
  /** The mixer reports it; writes are refused. */
  readonly?: boolean;
  /** A command rather than a setting (a snapshot load, a console reset): why a write needs the user's explicit confirmation. */
  confirm?: string;
}

export interface SetOptions {
  /** The user explicitly confirmed this write; required for parameters with `confirm`. */
  confirmed?: boolean;
}

export interface ParameterValue {
  address: string;
  value: string | number;
  displayValue: string;
}

export interface ConnectionConfig {
  ip: string;
  port: number;
}

export interface DeviceDriver {
  readonly deviceType: string;
  connect(config: ConnectionConfig): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
  getInfo(): Promise<Record<string, string>>;
  listParameters(section?: string): ParameterMetadata[];
  getParameter(address: string): Promise<ParameterValue>;
  setParameter(address: string, value: string | number, options?: SetOptions): Promise<ParameterValue>;
  getSnapshot(section?: string): Promise<ParameterValue[]>;
  pushSnapshot(values: Array<{ address: string; value: string | number }>): Promise<void>;
  /** Scene in native .scn lines, optionally only the nodes under `section` (e.g. `ch/01`). */
  getSnapshotScn(section?: string): Promise<string[]>;
  /** Only these nodes (`/ch/01/mix`), as .scn lines: a scene write's read-back. A node that doesn't answer is left out. */
  getSnapshotScnNodes?(nodes: string[]): Promise<string[]>;
  /** Pushes .scn node lines to the device. Nothing confirms them: read the nodes back to know what took. */
  pushSnapshotScn(lines: string[]): Promise<void>;
  /** Runs `run`, whose writes may reach the device together, all of them by the time it resolves. */
  writeBatch<T>(run: () => Promise<T>): Promise<T>;
  /** `onMissed`: changes may have been made that `onChange` wasn't told of; they are heard again from now on. */
  startMonitoring(onChange: (param: ParameterValue) => void, onMissed?: () => void): () => void;
  stopMonitoring(): void;
}
