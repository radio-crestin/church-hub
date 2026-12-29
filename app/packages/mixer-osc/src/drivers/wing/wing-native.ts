// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import net from 'node:net'

const ESCAPE = 0xdf
const CHANNEL_BASE = 0xd0
const CHANNELS = 14
/** The connection's channels: the mixer's parameters, and requests for meters. */
export const AUDIO_CHANNEL = 1
export const METER_CHANNEL = 3

/**
 * A parameter the WING reports changed: its number and its value. A float comes as text, so that a list's number ("3",
 * a ratio) isn't taken for the place of a choice in it.
 */
export interface WingChange {
  hash: number
  value: string | number
}

/**
 * Splits what the connection carries into its channels: `df d<n>` switches the channel, `df de` is a lone `df` before a
 * byte that would read as a switch. Follows the document's receive routine, state kept between packets.
 */
export class ChannelReader {
  private escaped = false
  private channel = -1

  read(bytes: Buffer, onData: (channel: number, byte: number) => void): void {
    for (const byte of bytes) this.take(byte, onData)
  }

  private take(
    byte: number,
    onData: (channel: number, byte: number) => void,
  ): void {
    if (byte === ESCAPE && !this.escaped) {
      this.escaped = true
      return
    }
    let data = byte
    if (this.escaped && byte !== ESCAPE) {
      this.escaped = false
      if (byte === ESCAPE - 1) data = ESCAPE
      else if (byte >= CHANNEL_BASE && byte < CHANNEL_BASE + CHANNELS) {
        this.channel = byte - CHANNEL_BASE
        return
      } else if (this.channel >= 0) onData(this.channel, ESCAPE)
    }
    if (this.channel >= 0) onData(this.channel, data)
  }
}

/** Bytes for one channel as the connection carries them: the switch to it, then the data with its `df`s escaped. */
export function onChannel(channel: number, data: Buffer): Buffer {
  const out: number[] = [ESCAPE, CHANNEL_BASE + channel]
  let escaped = false
  for (const byte of data) {
    if (escaped && byte >= CHANNEL_BASE && byte <= CHANNEL_BASE + CHANNELS) {
      out.push(ESCAPE - 1)
    }
    out.push(byte)
    escaped = byte === ESCAPE
  }
  if (escaped) out.push(ESCAPE - 1)
  return Buffer.from(out)
}

/** How many bytes follow each token, or how a token's own bytes say it; the tokens of the document's table 2. */
function dataLength(token: number, bytes: number[]): number | null {
  if (token >= 0x80 && token <= 0xbf) return token - 0x80 + 1
  if (token >= 0xc0 && token <= 0xcf) return token - 0xc0 + 1
  switch (token) {
    case 0xd1:
      return bytes.length > 1 ? 2 + (bytes[1] as number) : null
    case 0xd2:
    case 0xd3:
      return 2
    case 0xd4:
    case 0xd5:
    case 0xd6:
    case 0xd7:
      return 4
    case 0xd9:
      return 1
    case ESCAPE:
      return bytes.length > 2
        ? 2 + (((bytes[1] as number) << 8) | (bytes[2] as number))
        : null
    default:
      return 0
  }
}

/** Reads the parameters' channel: `d7 <number>` names a parameter, the token after it is its new value. */
export class ChangeReader {
  private waiting: number[] = []
  private hash: number | null = null

  take(byte: number, onChange: (change: WingChange) => void): void {
    this.waiting.push(byte)
    const token = this.waiting[0] as number
    const length = dataLength(token, this.waiting)
    if (length === null || this.waiting.length < length + 1) return
    const data = Buffer.from(this.waiting.slice(1))
    this.waiting = []
    if (token === 0xd7) {
      this.hash = data.readUInt32BE(0)
      return
    }
    const value = valueOf(token, data)
    if (value === null) this.hash = null
    else if (this.hash !== null) {
      onChange({ hash: this.hash, value })
      this.hash = null
    }
  }
}

/** A value token's value; null for one that isn't (navigation, a definition, a raw 0..1 position). */
function valueOf(token: number, data: Buffer): string | number | null {
  if (token <= 0x3f) return token
  if (token >= 0x80 && token <= 0xbf) return data.toString('latin1')
  switch (token) {
    case 0xd0:
      return ''
    case 0xd1:
      return data.toString('latin1', 1)
    case 0xd3:
      return data.readInt16BE(0)
    case 0xd4:
      return data.readInt32BE(0)
    case 0xd5:
      return String(data.readFloatBE(0))
    default:
      return null
  }
}

const CONNECT_MS = 3000
/** The WING ends a connection quiet for 10 s. */
const KEEP_ALIVE_MS = 4000

export interface NativeEvents {
  onChange(change: WingChange): void
  /** The connection ended by itself (the WING left, refused it, or its lock forbids it). */
  onClosed(reason: string): void
}

/** The WING's own connection (TCP): the changes of every parameter, whoever makes them, and requests for meters. */
export class WingNativeConnection {
  private closed = false

  private constructor(
    private readonly socket: net.Socket,
    private readonly events: NativeEvents,
  ) {
    const channels = new ChannelReader()
    const changes = new ChangeReader()
    socket.on('data', (bytes: Buffer) =>
      channels.read(bytes, (channel, byte) => {
        if (channel === AUDIO_CHANNEL)
          changes.take(byte, (change) => events.onChange(change))
      }),
    )
    socket.on('error', (error) => this.end(error.message))
    socket.on('close', () => this.end('closed by the mixer'))
    const alive = setInterval(
      () => this.send(AUDIO_CHANNEL, Buffer.alloc(0)),
      KEEP_ALIVE_MS,
    )
    socket.on('close', () => clearInterval(alive))
    this.send(AUDIO_CHANNEL, Buffer.alloc(0))
  }

  static open(
    ip: string,
    port: number,
    events: NativeEvents,
  ): Promise<WingNativeConnection> {
    return new Promise((resolve, reject) => {
      const socket = net.connect({ host: ip, port, noDelay: true })
      const fail = (error: Error) => {
        socket.destroy()
        reject(error)
      }
      socket.setTimeout(CONNECT_MS, () => fail(new Error('no answer')))
      socket.once('error', fail)
      socket.once('connect', () => {
        socket.setTimeout(0)
        socket.off('error', fail)
        resolve(new WingNativeConnection(socket, events))
      })
    })
  }

  send(channel: number, data: Buffer): void {
    if (!this.closed) this.socket.write(onChannel(channel, data))
  }

  close(): void {
    this.closed = true
    this.socket.destroy()
  }

  private end(reason: string): void {
    if (this.closed) return
    this.closed = true
    this.socket.destroy()
    this.events.onClosed(reason)
  }
}
