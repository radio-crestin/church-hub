// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { OscClient } from '../../osc/osc-client.js';
import type { OscMessage } from '../../osc/osc-types.js';
import { logger } from '../../logger.js';

const XREMOTE_INTERVAL_MS = 8000;
/** A meter subscription lasts 10 s on both consoles: it is renewed well before. */
const METER_RENEW_INTERVAL_MS = 7000;
/** X32: a bank every 50 ms × this. */
const X32_TIME_FACTOR = 1;

export interface MonitorOptions {
  /** Device protocol: how meters are subscribed (/meters ,si on X32, ,siii on X-Air) */
  protocol?: 'x32' | 'xair';
}

export class OscMonitor {
  private xremoteInterval: ReturnType<typeof setInterval> | null = null;
  private renewInterval: ReturnType<typeof setInterval> | null = null;
  private rtaRenewInterval: ReturnType<typeof setInterval> | null = null;
  private consoleRenewInterval: ReturnType<typeof setInterval> | null = null;
  private unsubscribe: (() => void) | null = null;
  private protocol: 'x32' | 'xair' = 'x32';

  start(
    oscClient: OscClient,
    onMessage: (msg: OscMessage) => void,
    options?: MonitorOptions,
  ): void {
    if (this.xremoteInterval) {
      this.stop();
    }

    this.protocol = options?.protocol ?? 'x32';
    const keepaliveCmd = this.protocol === 'xair' ? '/xremotenfb' : '/xremote';

    // Keep-alive heartbeat
    oscClient.send(keepaliveCmd);
    this.xremoteInterval = setInterval(() => {
      oscClient.send(keepaliveCmd);
    }, XREMOTE_INTERVAL_MS);

    // Register message handler BEFORE polling to avoid race condition
    this.unsubscribe = oscClient.onMessage(onMessage);

    logger.info('Monitoring started', { protocol: this.protocol });
  }

  /**
   * Asks for a meter bank for the next 10 s: X32 `/meters ,si <bank> 1` (every
   * 50 ms), X-Air `/meters ,siii <bank> 0 0 0`.
   */
  private subscribe(oscClient: OscClient, address: string): void {
    if (this.protocol === 'xair') oscClient.sendMeterSubscribe(address);
    else oscClient.send('/meters', address, X32_TIME_FACTOR);
  }

  /** Subscribes to the banks now and again every 7 s, before the console's 10 s run out. */
  private keepSubscribed(oscClient: OscClient, addresses: string[]): ReturnType<typeof setInterval> {
    const subscribe = () => {
      for (const address of addresses) this.subscribe(oscClient, address);
    };
    subscribe();
    return setInterval(subscribe, METER_RENEW_INTERVAL_MS);
  }

  /** Streams the meter banks (CH-259: only while someone watches them). */
  startMeters(oscClient: OscClient, addresses: string[]): void {
    this.stopMeters();
    this.renewInterval = this.keepSubscribed(oscClient, addresses);
  }

  /** Stops renewing: the console sends none once its subscription runs out. */
  stopMeters(): void {
    if (this.renewInterval) clearInterval(this.renewInterval);
    this.renewInterval = null;
  }

  get isMetering(): boolean {
    return this.renewInterval !== null;
  }

  /** Streams the console's other banks (inputs, effects, outputs…), on demand, apart from the strips' levels. */
  startConsoleMeters(oscClient: OscClient, addresses: string[]): void {
    this.stopConsoleMeters();
    if (addresses.length > 0) this.consoleRenewInterval = this.keepSubscribed(oscClient, addresses);
  }

  stopConsoleMeters(): void {
    if (this.consoleRenewInterval) clearInterval(this.consoleRenewInterval);
    this.consoleRenewInterval = null;
  }

  get isConsoleMetering(): boolean {
    return this.consoleRenewInterval !== null;
  }

  /** Streams the analyser's bank, on demand, apart from the level meters. */
  startRta(oscClient: OscClient, rtaAddress: string): void {
    this.stopRta();
    this.rtaRenewInterval = this.keepSubscribed(oscClient, [rtaAddress]);
    logger.info('RTA subscription started', { rtaAddress, protocol: this.protocol });
  }

  /** Stop the RTA meter subscription */
  stopRta(): void {
    if (this.rtaRenewInterval) clearInterval(this.rtaRenewInterval);
    this.rtaRenewInterval = null;
  }

  get isRtaActive(): boolean {
    return this.rtaRenewInterval !== null;
  }

  stop(): void {
    if (this.xremoteInterval) {
      clearInterval(this.xremoteInterval);
      this.xremoteInterval = null;
    }
    this.stopMeters();
    this.stopConsoleMeters();
    this.stopRta();
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    logger.info('Monitoring stopped');
  }

  get isRunning(): boolean {
    return this.xremoteInterval !== null;
  }
}
