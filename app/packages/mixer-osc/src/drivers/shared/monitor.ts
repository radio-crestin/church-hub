// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { OscClient } from '../../osc/osc-client.js';
import type { OscMessage } from '../../osc/osc-types.js';
import { logger } from '../../logger.js';

const XREMOTE_INTERVAL_MS = 8000;
const METER_POLL_INTERVAL_MS = 20;
const METER_RENEW_INTERVAL_MS = 7000;

export interface MonitorOptions {
  /** Device protocol: 'x32' polls meters, 'xair' subscribes via /meters + /renew */
  protocol?: 'x32' | 'xair';
}

export class OscMonitor {
  private xremoteInterval: ReturnType<typeof setInterval> | null = null;
  private meterInterval: ReturnType<typeof setInterval> | null = null;
  private renewInterval: ReturnType<typeof setInterval> | null = null;
  private rtaPollInterval: ReturnType<typeof setInterval> | null = null;
  private rtaRenewInterval: ReturnType<typeof setInterval> | null = null;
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

  /** X32: poll meter addresses periodically */
  private startX32Meters(oscClient: OscClient, addresses: string[], intervalMs: number): void {
    const pollMeters = () => {
      for (const addr of addresses) {
        oscClient.send(addr);
      }
    };
    pollMeters();
    this.meterInterval = setInterval(pollMeters, intervalMs);
  }

  /** X-Air: subscribe via /meters ,siii then re-subscribe periodically */
  private startXairMeters(oscClient: OscClient, addresses: string[]): void {
    const subscribe = () => {
      for (const addr of addresses) {
        oscClient.sendMeterSubscribe(addr);
      }
    };

    // Initial subscription
    subscribe();

    // Re-subscribe periodically (XR18 drops meters after ~10s)
    this.renewInterval = setInterval(subscribe, METER_RENEW_INTERVAL_MS);
  }

  /**
   * Streams the meter banks (CH-259: only while someone watches them): X32 asks
   * for each bank every 20 ms, X-Air subscribes and renews every 7 s.
   */
  startMeters(oscClient: OscClient, addresses: string[]): void {
    this.stopMeters();
    if (this.protocol === 'xair') this.startXairMeters(oscClient, addresses);
    else this.startX32Meters(oscClient, addresses, METER_POLL_INTERVAL_MS);
  }

  /** Stops asking for meters: the console sends none once its subscription runs out. */
  stopMeters(): void {
    if (this.meterInterval) clearInterval(this.meterInterval);
    if (this.renewInterval) clearInterval(this.renewInterval);
    this.meterInterval = null;
    this.renewInterval = null;
  }

  get isMetering(): boolean {
    return this.meterInterval !== null || this.renewInterval !== null;
  }

  /** Start subscribing to an RTA meter address (on demand, separate from level meters) */
  startRta(oscClient: OscClient, rtaAddress: string): void {
    this.stopRta();

    if (this.protocol === 'xair') {
      oscClient.sendMeterSubscribe(rtaAddress);
      this.rtaRenewInterval = setInterval(() => {
        oscClient.sendMeterSubscribe(rtaAddress);
      }, METER_RENEW_INTERVAL_MS);
    } else {
      const poll = () => oscClient.send(rtaAddress);
      poll();
      this.rtaPollInterval = setInterval(poll, METER_POLL_INTERVAL_MS);
    }
    logger.info('RTA subscription started', { rtaAddress, protocol: this.protocol });
  }

  /** Stop the RTA meter subscription */
  stopRta(): void {
    if (this.rtaPollInterval) {
      clearInterval(this.rtaPollInterval);
      this.rtaPollInterval = null;
    }
    if (this.rtaRenewInterval) {
      clearInterval(this.rtaRenewInterval);
      this.rtaRenewInterval = null;
    }
  }

  get isRtaActive(): boolean {
    return this.rtaPollInterval !== null || this.rtaRenewInterval !== null;
  }

  stop(): void {
    if (this.xremoteInterval) {
      clearInterval(this.xremoteInterval);
      this.xremoteInterval = null;
    }
    this.stopMeters();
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
