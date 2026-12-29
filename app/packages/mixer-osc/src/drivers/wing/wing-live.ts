// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.

import type { WingDefinition } from './wing-definitions.js'
import type { WingMeters } from './wing-meters.js'
import { type WingChange, WingNativeConnection } from './wing-native.js'
import { logger } from '../../logger.js'
import type { OscClient } from '../../osc/osc-client.js'

/** An OSC subscription lasts 10 s. */
const SUBSCRIBE_MS = 4000
const RETRY_MS = 2000
const RETRY_MAX_MS = 30_000
/**
 * A WING that ended one connection late may end each one so. The subscription is kept until one has stayed open this
 * long: let go sooner, each end would have every strip read again.
 */
const ACCEPTED_MS = 60_000
/** Nodes asked for at once: the WING answers each in one packet. */
const ASKED_AT_ONCE = 8
const NAMELESS = 'it does not say its parameters'

export interface WingLiveOptions {
  ip: string
  nativePort: number
  client: OscClient
  meters: WingMeters
  /** Every node whose parameters Church Hub shows. */
  nodes: string[]
  /** What the WING says a node holds; it also takes note of it (ranges, models). */
  describe(node: string): Promise<WingDefinition[]>
  /** A parameter changed, by the WING's path (`ch/1/fdr`). */
  onChange(path: string, value: string | number): void
  /** Changes may have been told to nobody: its own connection ended, and no subscription stood in for it. */
  onMissed(): void
}

/**
 * The WING's changes as they happen, whoever makes them: over its own connection, which many apps can share. That one
 * names a parameter by a number only, so each node is asked once what its parameters' numbers are; changes that come
 * meanwhile wait. While there is no such connection (its remote lock, an old firmware) the OSC subscription stands in:
 * the WING keeps one of those, for the last app that asked, and no meters come with it.
 */
export class WingLive {
  private connection: WingNativeConnection | null = null
  private subscription: ReturnType<typeof setInterval> | null = null
  private retry: ReturnType<typeof setTimeout> | null = null
  private failures = 0
  /** The last try at its own connection; one that ends after `drop` counts for nothing. */
  private opening: Promise<void> | null = null
  private tries = 0
  private readonly paths = new Map<number, string>()
  private waiting: WingChange[] | null = null
  private named = false
  /** A strip's own node before what is in it: its fader and mute are what moves most. */
  private readonly nodes: string[]
  private readonly stopListening: () => void

  constructor(private readonly options: WingLiveOptions) {
    const depth = (node: string) => node.split('/').length
    this.nodes = options.nodes.toSorted((a, b) => depth(a) - depth(b))
    this.stopListening = options.client.onMessage((message, answered) => {
      const { address, args } = message
      const [value] = args
      if (!this.subscription || answered || args.length !== 1) return
      if (typeof value !== 'string' && typeof value !== 'number') return
      // A list's choice comes as its word or its number ("3.0"), never as its place.
      options.onChange(address.slice(1), String(value))
    })
  }

  /** Its own connection was refused or lost: no meters, and changes over the OSC subscription, which another app can take. */
  get isRefused(): boolean {
    return this.connection === null && this.failures > 0
  }

  /**
   * Settles once the WING's changes come, over its own connection or else the subscription: what is read after it
   * misses none. `again`: the WING was gone, so a connection from before may be dead without having said so, and a
   * block may hold another model, whose parameters have other numbers. The subscription covers it until its own
   * connection has shown that it isn't refused and has said those numbers.
   */
  listen(again: boolean): Promise<void> {
    if (again) {
      this.drop()
      this.subscribe('it was gone')
    }
    this.opening ??= this.connect()
    return this.opening
  }

  stop(): void {
    this.stopListening()
    this.unsubscribe()
    this.drop()
  }

  private drop(): void {
    this.tries++
    if (this.retry) clearTimeout(this.retry)
    this.options.meters.use(null)
    this.connection?.close()
    this.connection = null
    this.opening = null
    this.waiting = null
    this.named = false
  }

  /** Notes the numbers of a node's parameters (a block that loaded another model has new ones). */
  note(node: string, definitions: WingDefinition[]): void {
    for (const { hash, name, kind } of definitions) {
      if (kind !== 'node') this.paths.set(hash, `${node}/${name}`)
    }
    const waited = this.waiting
    if (!waited?.length) return
    this.waiting = []
    for (const change of waited) this.take(change)
  }

  private async connect(): Promise<void> {
    const { ip, nativePort, meters } = this.options
    const own = this.tries
    let connection: WingNativeConnection
    try {
      connection = await WingNativeConnection.open(ip, nativePort, {
        onChange: (change) => this.take(change),
        onClosed: (reason) => this.lost(reason),
      })
    } catch (error) {
      if (own === this.tries)
        this.lost(error instanceof Error ? error.message : String(error))
      return
    }
    if (own !== this.tries) return connection.close()
    this.connection = connection
    meters.use(connection)
    // Its changes come by number: they wait for their names, and some WING may never say one.
    if (!this.named) {
      this.waiting ??= []
      if (!this.subscription) {
        const names = await this.options.describe(this.nodes[0] ?? '')
        if (this.connection !== connection) return
        if (names.length === 0) this.subscribe(NAMELESS)
      }
    }
    this.settle(connection).catch((error: unknown) => {
      if (this.connection === connection) this.subscribe(String(error))
    })
  }

  /** The subscription is let go once the changes on its own connection have their names. */
  private async settle(connection: WingNativeConnection): Promise<void> {
    if (!this.named) await this.learnNames(connection)
    if (this.failures > 0) await new Promise((r) => setTimeout(r, ACCEPTED_MS))
    if (this.connection !== connection) return
    this.failures = 0
    if (this.named) this.unsubscribe()
    else this.subscribe(NAMELESS)
  }

  private lost(reason: string): void {
    this.options.meters.use(null)
    this.connection = null
    const wasAlone = this.subscription === null
    this.subscribe(reason)
    const wait = Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** this.failures++)
    if (this.retry) clearTimeout(this.retry)
    this.retry = setTimeout(() => {
      this.opening = this.connect()
    }, wait)
    if (wasAlone) this.options.onMissed()
  }

  private async learnNames(connection: WingNativeConnection): Promise<void> {
    const isOver = () => this.connection !== connection
    const nodes = [...this.nodes]
    let answered = 0
    const ask = async () => {
      for (
        let node = nodes.shift();
        node !== undefined && !isOver();
        node = nodes.shift()
      ) {
        const definitions = await this.options.describe(node)
        if (definitions.length > 0) answered++
        // Nothing after a good few nodes: this WING doesn't answer such requests at all.
        else if (answered === 0 && this.nodes.length - nodes.length > 40) return
      }
    }
    await Promise.all(Array.from({ length: ASKED_AT_ONCE }, ask))
    if (isOver()) return
    this.named = answered > 0
    logger.info('WING parameters read', {
      nodes: this.nodes.length,
      answered,
    })
    // What is left is nothing Church Hub shows.
    this.waiting = null
  }

  private take(change: WingChange): void {
    const path = this.paths.get(change.hash)
    if (path !== undefined) this.options.onChange(path, change.value)
    else this.waiting?.push(change)
  }

  private subscribe(why: string): void {
    const ask = () => this.options.client.send('/*S')
    // Also when it is held already: a WING that restarted has forgotten it.
    ask()
    if (this.subscription) return
    logger.warn('WING changes come over OSC, which only one app can use', {
      why,
    })
    this.subscription = setInterval(ask, SUBSCRIBE_MS)
  }

  private unsubscribe(): void {
    if (this.subscription) clearInterval(this.subscription)
    this.subscription = null
  }
}
