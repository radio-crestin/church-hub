// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { OscClient } from '../../osc/osc-client.js';
import type { OscMessage } from '../../osc/osc-types.js';
import { logger } from '../../logger.js';

/** /xremote lasts 10 s on both consoles: renewed every 2 s, as X AIR Edit does, so a lost packet or two never ends it. */
const XREMOTE_INTERVAL_MS = 2000;
/** X32: a meter subscription lasts 10 s, sent again well before. */
const METER_RENEW_INTERVAL_MS = 7000;
/** A bank every 50 ms × this (the console's fastest). */
const TIME_FACTOR = 1;
/** X Air, as X AIR Edit does: each bank renewed by its name every 2 s, and subscribed afresh every 10 s. */
const XAIR_RENEW_MS = 2000;
const XAIR_RESUBSCRIBE_EVERY = 5;

/** The name an X Air bank is subscribed and answered under: the bank without its slash (X AIR Edit's `meters/1`). */
const xairAlias = (address: string) => address.replace(/^\//, '');

export interface MonitorOptions {
  /** Device protocol: how meters are subscribed (/meters ,si on X32, ,siii on X-Air) */
  protocol?: 'x32' | 'xair';
}

export class OscMonitor {
  private xremoteInterval: ReturnType<typeof setInterval> | null = null;
  private meters: (() => void) | null = null;
  private rta: (() => void) | null = null;
  private consoleMeters: (() => void) | null = null;
  private unsubscribe: (() => void) | null = null;
  private protocol: 'x32' | 'xair' = 'x32';

  /** Asks the mixer for its changes: it tells them for the next 10 s. */
  follow(oscClient: OscClient): void {
    oscClient.send(this.protocol === 'xair' ? '/xremotenfb' : '/xremote');
  }

  start(
    oscClient: OscClient,
    onMessage: (msg: OscMessage) => void,
    options?: MonitorOptions,
  ): void {
    if (this.xremoteInterval) {
      this.stop();
    }

    this.protocol = options?.protocol ?? 'x32';

    // Keep-alive heartbeat
    this.follow(oscClient);
    this.xremoteInterval = setInterval(() => this.follow(oscClient), XREMOTE_INTERVAL_MS);

    // Register message handler BEFORE polling to avoid race condition
    this.unsubscribe = oscClient.onMessage(onMessage);

    logger.info('Monitoring started', { protocol: this.protocol });
  }

  /**
   * Keeps meter banks streaming until the returned stop: X Air `/batchsubscribe ,ssiii <alias> <bank> 0 0 1` (a bank
   * every 50 ms), renewed by `/renew ,s <alias>` every 2 s and subscribed afresh every 10 s, then `/unsubscribe`d so the
   * console stops at once (what X AIR Edit sends); X32 `/meters ,si <bank> 1`, sent again every 7 s.
   */
  private keepSubscribed(oscClient: OscClient, addresses: string[]): () => void {
    if (this.protocol !== 'xair') {
      const subscribe = () => {
        for (const address of addresses) oscClient.send('/meters', address, TIME_FACTOR);
      };
      subscribe();
      const timer = setInterval(subscribe, METER_RENEW_INTERVAL_MS);
      return () => clearInterval(timer);
    }
    const subscribe = () => {
      for (const address of addresses) oscClient.send('/batchsubscribe', xairAlias(address), address, 0, 0, TIME_FACTOR);
    };
    subscribe();
    let renewals = 0;
    const timer = setInterval(() => {
      if (++renewals % XAIR_RESUBSCRIBE_EVERY === 0) subscribe();
      else for (const address of addresses) oscClient.send('/renew', xairAlias(address));
    }, XAIR_RENEW_MS);
    return () => {
      clearInterval(timer);
      for (const address of addresses) oscClient.send('/unsubscribe', xairAlias(address));
    };
  }

  /** Streams the meter banks (CH-259: only while someone watches them). */
  startMeters(oscClient: OscClient, addresses: string[]): void {
    this.stopMeters();
    this.meters = this.keepSubscribed(oscClient, addresses);
  }

  /** Stops the banks: an X Air at once, an X32 once its subscription runs out. */
  stopMeters(): void {
    this.meters?.();
    this.meters = null;
  }

  get isMetering(): boolean {
    return this.meters !== null;
  }

  /** Streams the console's other banks (inputs, effects, outputs…), on demand, apart from the strips' levels. */
  startConsoleMeters(oscClient: OscClient, addresses: string[]): void {
    this.stopConsoleMeters();
    if (addresses.length > 0) this.consoleMeters = this.keepSubscribed(oscClient, addresses);
  }

  stopConsoleMeters(): void {
    this.consoleMeters?.();
    this.consoleMeters = null;
  }

  get isConsoleMetering(): boolean {
    return this.consoleMeters !== null;
  }

  /** Streams the analyser's bank, on demand, apart from the level meters. */
  startRta(oscClient: OscClient, rtaAddress: string): void {
    this.stopRta();
    this.rta = this.keepSubscribed(oscClient, [rtaAddress]);
    logger.info('RTA subscription started', { rtaAddress, protocol: this.protocol });
  }

  stopRta(): void {
    this.rta?.();
    this.rta = null;
  }

  get isRtaActive(): boolean {
    return this.rta !== null;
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
