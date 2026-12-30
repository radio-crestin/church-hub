// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import dgram from 'node:dgram';
import { type OscArg, type OscMessage } from './osc-types.js';
import { logger } from '../logger.js';

const OSC_INT32 = 'i' as const;
const OSC_FLOAT32 = 'f' as const;
const OSC_STRING = 's' as const;
const OSC_BLOB = 'b' as const;

/** A question that may get lost on the way (UDP) is asked again this often, this many times. */
const ASK_AGAIN_MS = 500;
const ASKS = 5;
/** During a read the mixer is asked this often whether it is there: this many times unheard in a row is a drop. */
const PING_MS = 50;
const DROP_PINGS = 4;
/** Asked again this many times while the mixer is heard, a node that stays silent isn't on it. */
const ABSENT_ASKS = 8;
/** Asked this many times in all, with answers still going missing: the network is too poor to read the mixer. */
const MOST_ASKS = 40;
/** Between two asks: an answer on its way comes in the meantime, or is still taken after the next. */
const ANSWERS_MS = 150;

/**
 * Nodes as the mixer has them: one without a line isn't on it. Not `isWhole`: the network dropped, or the mixer's changes
 * went unheard for a moment; one may have got lost, and the read may have stopped there.
 */
export interface NodesRead {
  lines: string[];
  isWhole: boolean;
}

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
  isAnswer: (msg: OscMessage) => boolean;
  resolve: (msg: OscMessage) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Whether a message answers a request with these arguments. A WING's node (`/ch/1`) is asked two things at one address:
 * its contents (`*`), told as text, and what it is made of (bytes), told as bytes. When one answer is late or lost, the
 * other's isn't taken for it.
 */
function answers([asked]: OscArg[], { args: [answer] }: OscMessage): boolean {
  if (asked === '*') return !Buffer.isBuffer(answer);
  if (Buffer.isBuffer(asked)) return Buffer.isBuffer(answer) || answer === 'NODE NOT FOUND';
  return true;
}

export class OscClient {
  private socket: dgram.Socket;
  private targetIp: string;
  private targetPort: number;
  private localPort: number;
  private pendingRequests = new Map<string, PendingRequest[]>();
  private messageHandlers: Array<(msg: OscMessage, answered: boolean) => void> = [];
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
      const req = pending?.find(({ isAnswer }) => isAnswer(msg));
      const answered = req !== undefined;
      if (pending && req) {
        pending.splice(pending.indexOf(req), 1);
        clearTimeout(req.timer);
        if (pending.length === 0) {
          this.pendingRequests.delete(msg.address);
        }
        req.resolve(msg);
      }

      for (const handler of this.messageHandlers) {
        handler(msg, answered);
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

  sendFloat(address: string, value: number): void {
    if (this.closed) return;
    const addressBuf = writeOscString(address);
    const typeBuf = writeOscString(',f');
    const valueBuf = Buffer.alloc(4);
    valueBuf.writeFloatBE(value, 0);
    const buf = Buffer.concat([addressBuf, typeBuf, valueBuf]);
    this.socket.send(buf, 0, buf.length, this.targetPort, this.targetIp);
  }

  /** Sends `address` (with `args`: a WING answers `/ch/1 ,s *` with that node's whole contents) and waits for its answer. */
  request(address: string, timeoutMs = 2000, ...args: OscArg[]): Promise<OscMessage> {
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

      const req: PendingRequest = { isAnswer: (msg) => answers(args, msg), resolve, reject, timer };

      if (!this.pendingRequests.has(address)) {
        this.pendingRequests.set(address, []);
      }
      this.pendingRequests.get(address)!.push(req);

      this.send(address, ...args);
    });
  }

  /**
   * `request`, asked again until answered: one lost packet, or a network just back, isn't a mixer that is gone.
   * `isFirst`: the first one was answered. Throws once it went `ASKS` times unanswered (2.5 s).
   */
  async ask(address: string): Promise<{ message: OscMessage; isFirst: boolean }> {
    for (let asked = 1; ; asked++) {
      try {
        return { message: await this.request(address, ASK_AGAIN_MS), isFirst: asked === 1 };
      } catch (error) {
        if (this.closed || asked === ASKS) throw error;
      }
    }
  }

  /**
   * Reads every one of these nodes the mixer has. Whether one that doesn't answer was lost on the way, or isn't on this
   * mixer (a small X Air has fewer channels), is told by asking again while the mixer is heard. Throws when it stopped
   * answering, or too much of what it says is lost.
   */
  async readNodes(paths: string[]): Promise<NodesRead> {
    const { lines, stop } = this.collectNodes();
    const network = this.watchNetwork('/info');
    let missing = paths;
    try {
      for (let asks = 0, inVain = 0; missing.length > 0 && inVain < ABSENT_ASKS && !network.hasDropped; asks++) {
        if (asks === MOST_ASKS) throw new Error('The mixer loses too many answers');
        network.longest = 0;
        await this.askNodes(missing, asks === 0 ? 2 : 5);
        await this.ask('/info');
        const left = () => missing.filter((path) => !lines.has('/' + path));
        if (left().length > 0) await new Promise((r) => setTimeout(r, ANSWERS_MS));
        const found = missing.length - left().length;
        missing = left();
        if (found > 0) inVain = 0;
        // Two pings lost in a row may have been a short drop: what it took with it says nothing.
        else if (network.longest <= 2) inVain++;
      }
      await this.ask('/info');
    } finally {
      network.stop();
      stop();
    }
    return {
      lines: paths.flatMap((path) => lines.get('/' + path)?.replace(/\n+$/, '') ?? []),
      isWhole: !network.hasDropped,
    };
  }

  /**
   * Until `stop`, asks `ping`, which the mixer always answers, all the time, and counts how often in a row it went out
   * with nothing heard since. Counted, not timed: a busy computer that hears late isn't a drop.
   */
  watchNetwork(ping: string) {
    let unheard = 0;
    const network = {
      /** The most in a row since it was last put back to 0; 1 when all is well. */
      longest: 0,
      hasDropped: false,
      stop: () => {
        clearInterval(timer);
        unsub();
      },
    };
    const unsub = this.onMessage(() => {
      unheard = 0;
    });
    const timer = setInterval(() => {
      this.send(ping);
      unheard++;
      network.longest = Math.max(network.longest, unheard);
      if (unheard > DROP_PINGS) network.hasDropped = true;
    }, PING_MS);
    return network;
  }

  private stopIfClosed(): void {
    if (this.closed) throw new Error('OscClient closed');
  }

  /** The lines of the nodes that answer from now until `stop`, by node (`/ch/01/config`). */
  private collectNodes(): { lines: Map<string, string>; stop: () => void } {
    const lines = new Map<string, string>();
    const stop = this.onMessage((msg) => {
      if (msg.address === 'node' || msg.address === '/node') {
        const line = String(msg.args[0] ?? '');
        const spaceIdx = line.indexOf(' ');
        const path = spaceIdx > 0 ? line.substring(0, spaceIdx) : line;
        if (path) lines.set(path, line);
      }
    });
    return { lines, stop };
  }

  /**
   * Sends all /node requests, `interPacketDelayMs` apart on average. Paced against the clock, not a sleep per request:
   * Windows' timers wake every ~15 ms, so 2 ms sleeps made a full scene read several times slower.
   */
  private async askNodes(nodePaths: string[], interPacketDelayMs: number): Promise<void> {
    const sendStart = Date.now();
    for (let i = 0; i < nodePaths.length; i++) {
      this.stopIfClosed();
      this.send('/node', nodePaths[i]!);
      const ahead = sendStart + (i + 1) * interPacketDelayMs - Date.now();
      if (ahead > 0) await new Promise((r) => setTimeout(r, ahead));
    }
  }

  /**
   * Fire all /node requests in a burst, collect responses asynchronously.
   * Returns a map of nodePath -> response line (e.g. "/ch/01/config \"Vocal\" 6 OFF 0").
   * Inter-packet delay prevents overwhelming the mixer's UDP buffer.
   * Throws as soon as the client is closed: nothing can answer it anymore, and
   * a read waiting out its timeouts would hold up whoever waits on it.
   */
  async nodesBurst(nodePaths: string[], interPacketDelayMs = 2, timeoutMs = 15000): Promise<Map<string, string>> {
    const { lines: results, stop } = this.collectNodes();

    try {
      await this.askNodes(nodePaths, interPacketDelayMs);

      // Wait for responses — stop early if no new results for 2s
      let lastSize = results.size;
      let lastChangeTime = Date.now();
      const waitStart = Date.now();
      while (results.size < nodePaths.length && Date.now() - waitStart < timeoutMs) {
        await new Promise((r) => setTimeout(r, 50));
        this.stopIfClosed();
        if (results.size !== lastSize) {
          lastSize = results.size;
          lastChangeTime = Date.now();
        } else if (Date.now() - lastChangeTime > 2000) {
          break; // no new results for 2s, stop waiting
        }
      }
      return results;
    } finally {
      stop();
    }
  }

  /** Every message as it comes; `answered`: it answered one of our requests, so it isn't news. */
  onMessage(handler: (msg: OscMessage, answered: boolean) => void): () => void {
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
