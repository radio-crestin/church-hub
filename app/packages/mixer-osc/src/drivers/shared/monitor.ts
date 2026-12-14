// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { OscClient } from '../../osc/osc-client.js';
import type { OscMessage } from '../../osc/osc-types.js';
import { logger } from '../../logger.js';

const XREMOTE_INTERVAL_MS = 8000;
const METER_POLL_INTERVAL_MS = 20;
const METER_RENEW_INTERVAL_MS = 7000;

export interface MonitorOptions {
  /** Enable meter polling (default: true) */
  meters?: boolean;
  /** Meter poll interval in ms (default: 20) */
  meterIntervalMs?: number;
  /** Meter bank addresses to poll (e.g. ['/meters/0', '/meters/1', ...]) */
  meterAddresses?: string[];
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

    // Meter setup
    const metersEnabled = options?.meters !== false;
    if (metersEnabled) {
      const addresses = options?.meterAddresses ?? ['/meters/0', '/meters/2'];

      if (this.protocol === 'xair') {
        this.startXairMeters(oscClient, addresses);
      } else {
        this.startX32Meters(oscClient, addresses, options?.meterIntervalMs ?? METER_POLL_INTERVAL_MS);
      }
    }
    logger.info('Monitoring started', { protocol: this.protocol, meters: options?.meters !== false });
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

  /** Update meter polling rate (e.g. faster during recording) */
  setMeterRate(oscClient: OscClient, intervalMs: number, addresses: string[]): void {
    if (this.protocol === 'xair') {
      // X-Air: re-subscribe (subscription rate is set on subscribe)
      for (const addr of addresses) {
        oscClient.sendMeterSubscribe(addr);
      }
      return;
    }
    // X32: adjust poll interval
    if (this.meterInterval) {
      clearInterval(this.meterInterval);
    }
    const pollMeters = () => {
      for (const addr of addresses) {
        oscClient.send(addr);
      }
    };
    this.meterInterval = setInterval(pollMeters, intervalMs);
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
    if (this.meterInterval) {
      clearInterval(this.meterInterval);
      this.meterInterval = null;
    }
    if (this.renewInterval) {
      clearInterval(this.renewInterval);
      this.renewInterval = null;
    }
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
