// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.

import type { DeviceDriver } from './device-driver.js'
import type { MeterState } from './meter-state.js'
import type { RtaState } from './rta-state.js'
import type { FxParamDef } from '../drivers/xair/xair-fx.js'

/**
 * What every mixer Church Hub drives does, whatever it is: its parameters (DeviceDriver), its meters and its analyser.
 * Each driver translates Church Hub's names and units into its own mixer's; nothing above it knows a mixer's protocol.
 */
export interface ConsoleDriver extends DeviceDriver {
  readonly meterState: MeterState
  readonly rtaState: RtaState
  getSnapshotScnNodes(nodes: string[]): Promise<string[]>

  /** The strips' levels and gain reductions, streamed only while someone watches them. */
  startMeters(): void
  stopMeters(): void
  readonly isMetering: boolean
  /** The mixer refuses the connection its levels come over (a WING's remote lock): none come, and its changes only while no other app asks for them. */
  readonly noLevels?: boolean
  /** The banks the strips' levels come in, so they can be told from the others. */
  readonly levelMeterAddresses: string[]

  /** The mixer's other meters (inputs, effects, outputs, DCAs), where it has them. */
  readonly hasConsoleMeters: boolean
  readonly consoleMeterAddresses: string[]
  startConsoleMeters(): void
  stopConsoleMeters(): void
  readonly isConsoleMetering: boolean

  readonly hasRta: boolean
  /** Points the analyser at a strip (`ch/01`), after its EQ; false when the mixer can't be pointed from here. */
  setRtaSource(stripId: string): Promise<boolean>
  startRta(): void
  stopRta(): void
  readonly isRtaActive: boolean

  /**
   * Learns what the model a block holds now is made of, from the mixer (a WING's swappable gates, EQs, compressors and
   * effects). Mixers whose models are known beforehand have none to learn.
   */
  loadModel?(typeAddress: string): Promise<void>
}

export type { FxParamDef }
