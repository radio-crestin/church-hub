import { endProcessTree } from './endProcessTree'
import { Scrollback } from './Scrollback'
import { windowsPty } from './windowsPty'
import type { ThinkingLevel } from '../../agents/thinking/thinkingLevels'
import { mixingLogger } from '../../logger'
import {
  KILL_GRACE_MS,
  SCROLLBACK_BYTES,
  VIEWER_MAX_PENDING,
} from '../constants'
import { isReviewSession } from '../identity/isReviewSession'
import type {
  LaunchPlan,
  TerminalAgent,
  TerminalInfo,
  ViewerSink,
} from '../types'

interface Viewer {
  sink: ViewerSink
  canInput: boolean
  cols: number
  rows: number
  lastActive: number
  /** How much may wait for it before it is too far behind. */
  mayWait: number
}

export interface TerminalSessionInit {
  id: string
  agent: TerminalAgent
  label: string
  sessionDir: string
  plan: LaunchPlan
  /** The agent's own session, kept for a conversation that takes its place. */
  agentSessionId: string | null
  /** How long its agent thinks; null for a shell. */
  thinking: ThinkingLevel | null
  cols: number
  rows: number
  /** The list changed: it started, exited, or a viewer came or went. */
  onChange: () => void
}

/**
 * One program in a PTY on this computer (AI Mixing's host/terminals Session):
 * its output is kept in a scrollback and sent to whoever is attached, and
 * nowhere else. Its size follows the viewer used last (the owner); the
 * others watch at that size.
 */
export class TerminalSession {
  readonly mode = 'terminal' as const
  readonly id: string
  readonly agent: TerminalAgent
  readonly label: string
  readonly sessionDir: string
  readonly plan: LaunchPlan
  agentSessionId: string | null
  thinking: ThinkingLevel | null
  readonly createdAt = Date.now()
  private readonly onChange: () => void
  private readonly log = new Scrollback(SCROLLBACK_BYTES)
  private readonly viewers = new Map<number, Viewer>()
  private owner: number | null = null
  private nextViewer = 1
  private proc: Bun.Subprocess | null = null
  private cols: number
  private rows: number
  private exitCode: number | null = null
  private exited = false
  private error: string | null = null

  constructor(init: TerminalSessionInit) {
    this.id = init.id
    this.agent = init.agent
    this.label = init.label
    this.sessionDir = init.sessionDir
    this.plan = init.plan
    this.agentSessionId = init.agentSessionId
    this.thinking = init.thinking
    this.cols = init.cols
    this.rows = init.rows
    this.onChange = init.onChange
  }

  /** The level it has when it starts again: a program in a PTY takes none as it runs. */
  setThinking(level: ThinkingLevel): void {
    this.thinking = level
  }

  /** Starts the program; a program that can't start is an exited terminal with its error. */
  start(): void {
    try {
      this.proc = Bun.spawn([this.plan.command, ...this.plan.args], {
        cwd: this.sessionDir,
        env: this.plan.env,
        terminal: {
          cols: this.cols,
          rows: this.rows,
          name: 'xterm-256color',
          data: (_terminal, bytes) => this.publish(bytes),
        },
      })
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error)
      mixingLogger.warn('A terminal could not start', {
        id: this.id,
        agent: this.agent,
        error: this.error,
      })
      this.markExited(null)
      return
    }
    void this.proc.exited.then((code) => {
      // ConPTY keeps its pipe open after the program ends: close it here.
      if (process.platform === 'win32') this.proc?.terminal?.close()
      this.markExited(code)
    })
  }

  info(): TerminalInfo {
    return {
      id: this.id,
      agent: this.agent,
      label: this.label,
      sessionDir: this.sessionDir,
      createdAt: this.createdAt,
      cols: this.cols,
      rows: this.rows,
      running: !this.exited,
      exitCode: this.exitCode,
      error: this.error,
      viewers: this.viewers.size,
      mode: this.mode,
      busy: false,
      waiting: null,
      review: isReviewSession(this.id),
      thinking: this.thinking,
      resumes: this.agentSessionId !== null,
    }
  }

  /** A viewer joins: it gets what it missed since `from` (or all that's held), then live output. */
  attach(
    sink: ViewerSink,
    { from, cols, rows, canInput }: AttachOptions,
  ): number {
    const id = this.nextViewer++
    const replay = this.log.since(from)
    this.viewers.set(id, {
      sink,
      canInput,
      cols,
      rows,
      lastActive: 0,
      // What it is given now, in full, may take a slow phone a while: closed
      // for that, it would open and be given it again (over the encrypted
      // link as text, a third longer).
      mayWait: VIEWER_MAX_PENDING + 2 * replay.bytes.length,
    })
    if (this.owner === null && canInput) this.owner = id
    sink.control({
      t: 'hello',
      protocol: 1,
      offset: replay.offset,
      reset: replay.reset,
      live: this.log.end,
      cols: this.cols,
      rows: this.rows,
      yours: this.owner === id,
      canInput,
      running: !this.exited,
      exitCode: this.exitCode,
      windowsPty: windowsPty(),
    })
    if (replay.bytes.length > 0) sink.output(replay.bytes)
    if (this.owner === id) this.applySize(cols, rows)
    this.onChange()
    return id
  }

  detach(viewerId: number): void {
    if (!this.viewers.delete(viewerId)) return
    if (this.owner === viewerId) {
      this.owner = this.lastActiveInputViewer()
      const next = this.owner === null ? null : this.viewers.get(this.owner)
      if (next) this.applySize(next.cols, next.rows)
    }
    this.onChange()
  }

  /** Typed input from a viewer that may type; it becomes the owner. */
  write(viewerId: number, data: string | Uint8Array): boolean {
    const viewer = this.viewers.get(viewerId)
    if (!viewer?.canInput || this.exited) return false
    this.activate(viewerId)
    this.proc?.terminal?.write(data)
    return true
  }

  /** A viewer's own size; the PTY takes it only from its owner. */
  resize(viewerId: number, cols: number, rows: number): void {
    const viewer = this.viewers.get(viewerId)
    if (!viewer) return
    viewer.cols = cols
    viewer.rows = rows
    if (this.owner === viewerId) this.applySize(cols, rows)
  }

  /** The viewer used last (typing, a tap, focus) owns the size. */
  activate(viewerId: number): void {
    const viewer = this.viewers.get(viewerId)
    if (!viewer?.canInput) return
    viewer.lastActive = Date.now()
    if (this.owner === viewerId) return
    this.owner = viewerId
    this.applySize(viewer.cols, viewer.rows)
  }

  /**
   * Ends the program and what it started (endProcessTree: SIGHUP to its
   * group, `graceMs` (about 2 s; less when Church Hub quits), then SIGKILL;
   * taskkill on Windows). Viewers get `closed` at once (or `replaced` when a
   * restart takes its place); resolves once the program is gone.
   */
  close({
    graceMs = KILL_GRACE_MS,
    replaced = false,
  }: {
    graceMs?: number
    replaced?: boolean
  } = {}): Promise<void> {
    for (const viewer of this.viewers.values()) {
      viewer.sink.control({ t: replaced ? 'replaced' : 'closed' })
      viewer.sink.close()
    }
    this.viewers.clear()
    this.owner = null
    const proc = this.proc
    if (!proc) return Promise.resolve()
    return endProcessTree(proc, () => proc.terminal?.close(), graceMs)
  }

  private publish(bytes: Uint8Array): void {
    // Bun reuses the buffer it hands over: keep a copy.
    const chunk = bytes.slice()
    this.log.append(chunk)
    for (const viewer of this.viewers.values()) {
      // Too far behind (a slow phone): it reconnects from what it has.
      if (viewer.sink.pending() > viewer.mayWait) viewer.sink.close()
      else viewer.sink.output(chunk)
    }
  }

  private markExited(code: number | null): void {
    if (this.exited) return
    this.exited = true
    this.exitCode = code
    for (const viewer of this.viewers.values()) {
      viewer.sink.control({ t: 'exit', code })
    }
    this.onChange()
  }

  private applySize(cols: number, rows: number): void {
    if (cols !== this.cols || rows !== this.rows) {
      this.cols = cols
      this.rows = rows
      if (!this.exited) this.proc?.terminal?.resize(cols, rows)
    }
    for (const [id, viewer] of this.viewers) {
      viewer.sink.control({
        t: 'size',
        cols: this.cols,
        rows: this.rows,
        yours: id === this.owner,
      })
    }
  }

  private lastActiveInputViewer(): number | null {
    let best: number | null = null
    let bestActive = -1
    for (const [id, viewer] of this.viewers) {
      if (viewer.canInput && viewer.lastActive > bestActive) {
        best = id
        bestActive = viewer.lastActive
      }
    }
    return best
  }
}

export interface AttachOptions {
  /** The offset the viewer had (a reconnect), or null for everything held. */
  from: number | null
  cols: number
  rows: number
  canInput: boolean
}
