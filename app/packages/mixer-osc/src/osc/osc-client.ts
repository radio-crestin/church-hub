// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import dgram from 'node:dgram';
import { type OscArg, type OscMessage } from './osc-types.js';
import { logger } from '../logger.js';

const OSC_INT32 = 'i' as const;
const OSC_FLOAT32 = 'f' as const;
const OSC_STRING = 's' as const;
const OSC_BLOB = 'b' as const;

function padToMultipleOf4(len: number): number {
  return len + (4 - (len % 4)) % 4;
}

function writeOscString(str: string): Buffer {
  const strBuf = Buffer.from(str + '\0', 'ascii');
  const padded = Buffer.alloc(padToMultipleOf4(strBuf.length));
  strBuf.copy(padded);
  return padded;
}

export function encodeOscMessage(address: string, args: OscArg[]): Buffer {
  const addressBuf = writeOscString(address);

  if (args.length === 0) {
    const typeBuf = writeOscString(',');
    return Buffer.concat([addressBuf, typeBuf]);
  }

  let typeTag = ',';
  const argBuffers: Buffer[] = [];

  for (const arg of args) {
    if (typeof arg === 'number') {
      if (Number.isInteger(arg)) {
        typeTag += OSC_INT32;
        const buf = Buffer.alloc(4);
        buf.writeInt32BE(arg, 0);
        argBuffers.push(buf);
      } else {
        typeTag += OSC_FLOAT32;
        const buf = Buffer.alloc(4);
        buf.writeFloatBE(arg, 0);
        argBuffers.push(buf);
      }
    } else if (typeof arg === 'string') {
      typeTag += OSC_STRING;
      argBuffers.push(writeOscString(arg));
    } else if (Buffer.isBuffer(arg)) {
      typeTag += OSC_BLOB;
      const sizeBuf = Buffer.alloc(4);
      sizeBuf.writeInt32BE(arg.length, 0);
      const padded = Buffer.alloc(padToMultipleOf4(arg.length));
      arg.copy(padded);
      argBuffers.push(Buffer.concat([sizeBuf, padded]));
    }
  }

  const typeBuf = writeOscString(typeTag);
  return Buffer.concat([addressBuf, typeBuf, ...argBuffers]);
}

export function decodeOscMessage(buf: Buffer): OscMessage | null {
  let offset = 0;

  const readString = (): string => {
    const end = buf.indexOf(0, offset);
    if (end === -1) return '';
    const str = buf.toString('ascii', offset, end);
    offset = padToMultipleOf4(end + 1);
    return str;
  };

  const address = readString();
  if (!address) return null;

  const typeTag = readString();
  const args: OscArg[] = [];

  if (typeTag.length <= 1) return { address, args };

  for (let i = 1; i < typeTag.length; i++) {
    const tag = typeTag[i];
    switch (tag) {
      case OSC_INT32:
        args.push(buf.readInt32BE(offset));
        offset += 4;
        break;
      case OSC_FLOAT32:
        args.push(buf.readFloatBE(offset));
        offset += 4;
        break;
      case OSC_STRING:
        args.push(readString());
        break;
      case OSC_BLOB: {
        const size = buf.readInt32BE(offset);
        offset += 4;
        args.push(buf.subarray(offset, offset + size));
        offset = padToMultipleOf4(offset + size);
        break;
      }
      default:
        break;
    }
  }

  return { address, args };
}

interface PendingRequest {
  resolve: (msg: OscMessage) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class OscClient {
  private socket: dgram.Socket;
  private targetIp: string;
  private targetPort: number;
  private localPort: number;
  private pendingRequests = new Map<string, PendingRequest[]>();
  private messageHandlers: Array<(msg: OscMessage) => void> = [];
  private closed = false;

  constructor(targetIp: string, targetPort: number, localPort = 0) {
    this.targetIp = targetIp;
    this.targetPort = targetPort;
    this.localPort = localPort;
    this.socket = dgram.createSocket('udp4');

    this.socket.on('message', (data: Buffer) => {
      const msg = decodeOscMessage(data);
      if (!msg) return;

      const pending = this.pendingRequests.get(msg.address);
      if (pending && pending.length > 0) {
        const req = pending.shift()!;
        clearTimeout(req.timer);
        if (pending.length === 0) {
          this.pendingRequests.delete(msg.address);
        }
        req.resolve(msg);
      }

      for (const handler of this.messageHandlers) {
        handler(msg);
      }
    });

    this.socket.on('error', (err) => {
      logger.error('OSC socket error', { error: err.message });
    });
  }

  async bind(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket.bind(this.localPort, () => {
        this.localPort = this.socket.address().port;
        resolve();
      });
      this.socket.once('error', reject);
    });
  }

  send(address: string, ...args: OscArg[]): void {
    if (this.closed) return;
    const buf = encodeOscMessage(address, args);
    this.socket.send(buf, 0, buf.length, this.targetPort, this.targetIp);
  }

  /** X-Air meter subscribe: /meters ,siii "<meterPath>" 0 0 0 */
  sendMeterSubscribe(meterPath: string): void {
    if (this.closed) return;
    const buf = encodeOscMessage('/meters', [meterPath, 0, 0, 0]);
    this.socket.send(buf, 0, buf.length, this.targetPort, this.targetIp);
  }

  /** X-Air meter renew: /renew ,s "<meterPath>" (path without leading slash) */
  sendRenew(meterPath: string): void {
    if (this.closed) return;
    const buf = encodeOscMessage('/renew', [meterPath]);
    this.socket.send(buf, 0, buf.length, this.targetPort, this.targetIp);
  }

  sendFloat(address: string, value: number): void {
    if (this.closed) return;
    const addressBuf = writeOscString(address);
    const typeBuf = writeOscString(',f');
    const valueBuf = Buffer.alloc(4);
    valueBuf.writeFloatBE(value, 0);
    const buf = Buffer.concat([addressBuf, typeBuf, valueBuf]);
    this.socket.send(buf, 0, buf.length, this.targetPort, this.targetIp);
  }

  request(address: string, timeoutMs = 2000): Promise<OscMessage> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const pending = this.pendingRequests.get(address);
        if (pending) {
          const idx = pending.findIndex((p) => p.timer === timer);
          if (idx >= 0) pending.splice(idx, 1);
          if (pending.length === 0) this.pendingRequests.delete(address);
        }
        reject(new Error(`OSC request timeout: ${address}`));
      }, timeoutMs);

      const req: PendingRequest = { resolve, reject, timer };

      if (!this.pendingRequests.has(address)) {
        this.pendingRequests.set(address, []);
      }
      this.pendingRequests.get(address)!.push(req);

      this.send(address);
    });
  }

  /**
   * Fire all /node requests in a burst, collect responses asynchronously.
   * Returns a map of nodePath -> response line (e.g. "/ch/01/config \"Vocal\" 6 OFF 0").
   * Inter-packet delay prevents overwhelming the mixer's UDP buffer.
   * Throws as soon as the client is closed: nothing can answer it anymore, and
   * a read waiting out its timeouts would hold up whoever waits on it.
   */
  async nodesBurst(nodePaths: string[], interPacketDelayMs = 2, timeoutMs = 15000): Promise<Map<string, string>> {
    const results = new Map<string, string>();
    const stopIfClosed = () => {
      if (this.closed) throw new Error('OscClient closed');
    };

    const unsub = this.onMessage((msg) => {
      if (msg.address === 'node' || msg.address === '/node') {
        const line = String(msg.args[0] ?? '');
        const spaceIdx = line.indexOf(' ');
        const path = spaceIdx > 0 ? line.substring(0, spaceIdx) : line;
        if (path) results.set(path, line);
      }
    });

    try {
      // Fire all /node requests, `interPacketDelayMs` apart on average. Paced against the clock, not a sleep per
      // request: Windows' timers wake every ~15 ms, so 2 ms sleeps made a full scene read several times slower.
      const sendStart = Date.now();
      for (let i = 0; i < nodePaths.length; i++) {
        stopIfClosed();
        this.send('/node', nodePaths[i]!);
        const ahead = sendStart + (i + 1) * interPacketDelayMs - Date.now();
        if (ahead > 0) await new Promise((r) => setTimeout(r, ahead));
      }

      // Wait for responses — stop early if no new results for 2s
      let lastSize = results.size;
      let lastChangeTime = Date.now();
      const waitStart = Date.now();
      while (results.size < nodePaths.length && Date.now() - waitStart < timeoutMs) {
        await new Promise((r) => setTimeout(r, 50));
        stopIfClosed();
        if (results.size !== lastSize) {
          lastSize = results.size;
          lastChangeTime = Date.now();
        } else if (Date.now() - lastChangeTime > 2000) {
          break; // no new results for 2s, stop waiting
        }
      }
      return results;
    } finally {
      unsub();
    }
  }

  onMessage(handler: (msg: OscMessage) => void): () => void {
    this.messageHandlers.push(handler);
    return () => {
      const idx = this.messageHandlers.indexOf(handler);
      if (idx >= 0) this.messageHandlers.splice(idx, 1);
    };
  }

  close(): void {
    this.closed = true;
    for (const [, pending] of this.pendingRequests) {
      for (const req of pending) {
        clearTimeout(req.timer);
        req.reject(new Error('OscClient closed'));
      }
    }
    this.pendingRequests.clear();
    this.messageHandlers = [];
    try {
      this.socket.close();
    } catch {
      // socket may already be closed
    }
  }
}
