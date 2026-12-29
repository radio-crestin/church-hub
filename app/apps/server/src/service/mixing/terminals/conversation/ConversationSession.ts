import type { AgentProtocol, ConversationHost } from './AgentProtocol'
import { answerText } from './answerText'
import type {
  AgentQuestion,
  ConversationAnswer,
  ConversationControl,
  ConversationItem,
  QuestionContext,
} from './types'
import { withMixerMark } from './withMixerMark'
import type { ThinkingLevel } from '../../agents/thinking/thinkingLevels'
import { mixingLogger } from '../../logger'
import { mixerWritersKnown } from '../../mcp/mixerWriters'
import type { ShownUi } from '../../question-ui/types'
import {
  CONVERSATION_LINE_MAX_BYTES,
  KILL_GRACE_MS,
  STDERR_TAIL_BYTES,
  VIEWER_MAX_PENDING,
} from '../constants'
import { isDroppedFile } from '../dropped-files/isDroppedFile'
import { isReviewSession } from '../identity/isReviewSession'
import { endProcessTree } from '../stream/endProcessTree'
import type {
  LaunchPlan,
  TerminalAgent,
  TerminalInfo,
  ViewerSink,
  WaitingPrompt,
} from '../types'

/** The request ids of questions asked with ask_user: answered here, then said to the agent. */
const ASK_USER_PREFIX = 'ask-user-'

export interface ConversationSessionInit {
  id: string
  agent: TerminalAgent
  label: string
  sessionDir: string
  plan: LaunchPlan
  /** The agent's own session (Claude Code's id, Codex's thread); null until Codex starts one. */
  agentSessionId: string | null
  /** How long its agent thinks; null for a shell. */
  thinking: ThinkingLevel | null
  /** What the conversation held before (its transcript, or the session this one replaces). */
  history: ConversationItem[]
  protocol: (host: ConversationHost) => AgentProtocol
  cols: number
  rows: number
  onChange: () => void
}

interface Viewer {
  sink: ViewerSink
  canInput: boolean
}

/**
 * An agent run headless and shown as a conversation: Claude Code over
 * stream-json, Codex over its app server (the protocol). Its items are kept
 * here and sent whole to every viewer as they change; what someone writes,
 * their answers to its permission prompts and Stop go to the agent. Only a
 * viewer who may type sends any of them; what is said is never logged.
 */
export class ConversationSession {
  readonly mode = 'conversation' as const
  readonly id: string
  readonly agent: TerminalAgent
  readonly label: string
  readonly sessionDir: string
  readonly plan: LaunchPlan
  readonly createdAt = Date.now()
  agentSessionId: string | null
  thinking: ThinkingLevel | null
  private readonly onChange: () => void
  private readonly protocol: AgentProtocol
  private readonly items: ConversationItem[]
  private readonly index = new Map<string, number>()
  private readonly viewers = new Map<number, Viewer>()
  private nextViewer = 1
  private proc: Bun.Subprocess<'pipe', 'pipe', 'pipe'> | null = null
  /** Lines for the agent from before it runs: a switched session is shown while its old program still ends. */
  private readonly early: string[] = []
  private busy = false
  private exited = false
  private exitCode: number | null = null
  private error: string | null = null
  private stderrTail = ''
  private readonly cols: number
  private readonly rows: number

  constructor(init: ConversationSessionInit) {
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
    this.items = [...init.history]
    this.items.forEach((item, i) => this.index.set(item.id, i))
    if (init.history.length > 0) void this.markHistory()
    this.protocol = init.protocol({
      upsert: (item) => this.upsert(item),
      append: (id, text) => this.append(id, text),
      item: (id) => {
        const i = this.index.get(id)
        return i === undefined ? undefined : this.items[i]
      },
      setBusy: (busy) => this.setBusy(busy),
      write: (message) => this.writeLine(message),
      setAgentSessionId: (id) => {
        this.agentSessionId = id
      },
    })
  }

  /** Starts the agent; one that can't start is an ended session with its error. */
  start(): void {
    try {
      this.proc = Bun.spawn([this.plan.command, ...this.plan.args], {
        cwd: this.sessionDir,
        env: this.plan.env,
        stdin: 'pipe',
        stdout: 'pipe',
        stderr: 'pipe',
        // Its own process group on macOS and Linux, ended whole as a
        // terminal's is; never on Windows, where a detached child has no
        // console and a `.cmd` agent's output never reaches the pipe
        // (endProcessTree ends its tree with taskkill there).
        detached: process.platform !== 'win32',
        windowsHide: true,
      })
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error)
      mixingLogger.warn('A conversation could not start', {
        id: this.id,
        agent: this.agent,
        error: this.error,
      })
      this.markExited(null)
      return
    }
    void this.readLines(this.proc.stdout, (line) => this.protocol.onLine(line))
    void this.readLines(this.proc.stderr, (line) => {
      this.stderrTail = `${this.stderrTail}${line}\n`.slice(-STDERR_TAIL_BYTES)
    })
    void this.proc.exited.then((code) => this.markExited(code))
    this.protocol.start()
    for (const line of this.early.splice(0)) this.toAgent(line)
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
      busy: this.busy,
      waiting: this.waiting(),
      review: isReviewSession(this.id),
      thinking: this.thinking,
      resumes: this.agentSessionId !== null,
    }
  }

  /** The newest question or permission prompt still waiting on the person; null when none. */
  waiting(): WaitingPrompt | null {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i]!
      if (item.kind === 'question' && item.status === 'pending') {
        return {
          requestId: item.requestId,
          kind: 'question',
          text: item.questions[0]?.question ?? '',
          context: item.context ?? null,
          ...(item.questions[0] && { question: item.questions[0] }),
        }
      }
      if (item.kind === 'ask' && item.status === 'pending') {
        return {
          requestId: item.requestId,
          kind: 'ask',
          text: item.name,
          context: null,
        }
      }
    }
    return null
  }

  /** Church Hub's own item in the chat (a playbook step done). */
  post(item: ConversationItem): void {
    this.upsert(item)
  }

  /**
   * A question the agent asked with ask_user, as a card in the chat: the
   * person's answer goes to the agent as their next message. Returns its
   * request id; false when the session has ended.
   */
  ask(question: AgentQuestion, context: QuestionContext): string | false {
    if (this.exited) return false
    const requestId = `${ASK_USER_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    this.upsert({
      id: requestId,
      kind: 'question',
      requestId,
      questions: [question],
      answers: null,
      status: 'pending',
      context,
    })
    return requestId
  }

  /** A component the agent shows as an explanation (show_ui); its item id, false when the session has ended. */
  show(text: string, ui: ShownUi): string | false {
    if (this.exited) return false
    const id = `ui-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    this.upsert({ id, kind: 'ui', text, ui })
    return id
  }

  /** The conversation so far, for a session replacing this one. */
  history(): ConversationItem[] {
    return [...this.items]
  }

  /** How long its agent thinks from now on: told at once, a turn in progress too. */
  setThinking(level: ThinkingLevel): void {
    this.thinking = level
    if (!this.exited) this.protocol.setThinking(level)
  }

  isBusy(): boolean {
    return this.busy
  }

  /** A viewer joins: it gets every item, then each change. */
  attach(sink: ViewerSink, { canInput }: { canInput: boolean }): number {
    const id = this.nextViewer++
    this.viewers.set(id, { sink, canInput })
    this.send(sink, {
      t: 'conversation',
      items: this.items,
      busy: this.busy,
      canInput,
      running: !this.exited,
    })
    this.onChange()
    return id
  }

  detach(viewerId: number): void {
    if (this.viewers.delete(viewerId)) this.onChange()
  }

  /**
   * What someone wrote, with the paths of the files they dropped (only
   * files of this session's `files/` folder); false when they may not.
   */
  say(viewerId: number, text: string, files: string[]): boolean {
    const given = files.filter((path) => isDroppedFile(this.sessionDir, path))
    if (!this.mayAct(viewerId) || (!text.trim() && given.length === 0)) {
      return false
    }
    return this.protocol.say(text, given)
  }

  /** The first message, said for the person who started it (Start on a playbook). */
  begin(prompt: string): void {
    if (!this.exited) this.protocol.say(prompt, [])
  }

  /** An answer to a permission prompt or a question. */
  answer(viewerId: number, answer: ConversationAnswer): boolean {
    if (!this.mayAct(viewerId)) return false
    if (answer.requestId.startsWith(ASK_USER_PREFIX)) {
      return this.answerAskUser(answer)
    }
    return this.protocol.answer(answer)
  }

  /**
   * An ask_user card answered from elsewhere in the app (the Guide me
   * panel), by someone the route has let run sessions.
   */
  answerFromApp(answer: ConversationAnswer): boolean {
    if (this.exited || !answer.requestId.startsWith(ASK_USER_PREFIX)) {
      return false
    }
    return this.answerAskUser(answer)
  }

  /** An ask_user card answered: marked so, and said to the agent. */
  private answerAskUser(answer: ConversationAnswer): boolean {
    const i = this.index.get(answer.requestId)
    const item = i === undefined ? undefined : this.items[i]
    if (
      item?.kind !== 'question' ||
      item.status !== 'pending' ||
      !('answers' in answer)
    ) {
      return false
    }
    this.upsert({ ...item, answers: answer.answers, status: 'answered' })
    return this.protocol.say(answerText(item.questions, answer.answers), [])
  }

  /** Stops the turn running now; the session stays. */
  stop(viewerId: number): boolean {
    if (!this.mayAct(viewerId) || !this.busy) return false
    this.protocol.stop()
    return true
  }

  /** Ends the agent (as TerminalSession.close does); viewers get `closed`, or `replaced`. */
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
    const proc = this.proc
    if (!proc) return Promise.resolve()
    // Even once the agent has exited: a program it started may still run
    // in its group.
    return endProcessTree(proc, () => {}, graceMs)
  }

  private mayAct(viewerId: number): boolean {
    return Boolean(this.viewers.get(viewerId)?.canInput) && !this.exited
  }

  private upsert(plain: ConversationItem): void {
    const item = withMixerMark(plain)
    const i = this.index.get(item.id)
    if (i === undefined) {
      this.index.set(item.id, this.items.length)
      this.items.push(item)
    } else {
      this.items[i] = item
    }
    this.broadcast({ t: 'item', item })
    // The app's notice follows what waits on the person.
    if (item.kind === 'question' || item.kind === 'ask') this.onChange()
  }

  /** What it held from before Church Hub restarted: its tools' rows, marked once the agent has the tools loaded. */
  private async markHistory(): Promise<void> {
    await mixerWritersKnown
    for (const item of [...this.items]) {
      if (withMixerMark(item) !== item) this.upsert(item)
    }
  }

  /** More words of a text item: kept whole here, only the words sent. */
  private append(id: string, text: string): void {
    const i = this.index.get(id)
    const item = i === undefined ? undefined : this.items[i]
    if (i === undefined || item?.kind !== 'text') {
      this.upsert({ id, kind: 'text', text })
      return
    }
    this.items[i] = { ...item, text: item.text + text }
    this.broadcast({ t: 'delta', id, text })
  }

  private setBusy(busy: boolean): void {
    if (this.busy === busy) return
    this.busy = busy
    this.broadcast({ t: 'busy', busy })
    this.onChange()
  }

  private writeLine(message: unknown): void {
    if (this.exited) return
    const line = `${JSON.stringify(message)}\n`
    if (this.proc) this.toAgent(line)
    else this.early.push(line)
  }

  private toAgent(line: string): void {
    this.proc?.stdin.write(line)
    this.proc?.stdin.flush()
  }

  private broadcast(message: ConversationControl): void {
    for (const [id, viewer] of this.viewers) {
      // Too far behind (a slow phone): it reconnects and gets it all again.
      if (viewer.sink.pending() > VIEWER_MAX_PENDING) {
        this.viewers.delete(id)
        viewer.sink.close()
        this.onChange()
      } else this.send(viewer.sink, message)
    }
  }

  private send(sink: ViewerSink, message: ConversationControl): void {
    sink.control(message)
  }

  private async readLines(
    stream: ReadableStream<Uint8Array>,
    onLine: (line: string) => void,
  ): Promise<void> {
    const decoder = new TextDecoder()
    let pending = ''
    const reader = stream.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      pending += decoder.decode(value, { stream: true })
      let end = pending.indexOf('\n')
      while (end >= 0) {
        const line = pending.slice(0, end).trim()
        pending = pending.slice(end + 1)
        if (line) this.readLine(onLine, line)
        end = pending.indexOf('\n')
      }
      // A line with no end in sight (a runaway program): dropped, not held.
      if (pending.length > CONVERSATION_LINE_MAX_BYTES) {
        mixingLogger.warn('A conversation line was too long and was dropped', {
          id: this.id,
          length: pending.length,
        })
        pending = ''
      }
    }
    if (pending.trim()) this.readLine(onLine, pending.trim())
  }

  private readLine(onLine: (line: string) => void, line: string): void {
    try {
      onLine(line)
    } catch (error) {
      // Never its text, nor a parse error quoting it: it may be what was said.
      mixingLogger.warn('A conversation line could not be read', {
        id: this.id,
        error: error instanceof Error ? error.name : typeof error,
      })
    }
  }

  private markExited(code: number | null): void {
    if (this.exited) return
    this.exited = true
    this.exitCode = code
    this.setBusy(false)
    this.protocol.ended()
    const why = this.error ?? this.stderrTail.trim()
    if (code !== 0 && why) {
      this.upsert({ id: `exit-${Date.now()}`, kind: 'notice', text: why })
    }
    for (const viewer of this.viewers.values()) {
      viewer.sink.control({ t: 'exit', code })
    }
    this.onChange()
  }
}
