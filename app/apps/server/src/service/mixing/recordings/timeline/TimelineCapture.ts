import {
  type ConsoleDriver,
  getSceneSchema,
  parseScene,
  type SceneSchema,
  sameValue,
  sceneToLines,
} from '@church-hub/mixer-osc'

import { applyToScene } from './applyToScene'
import { ChangeThrottle } from './ChangeThrottle'
import { displayValue } from './displayValue'
import { parameterName } from './parameterName'
import { tokenIn } from './tokenIn'
import type {
  MixerChange,
  SceneFamily,
  StoredChange,
  TimelineState,
} from './types'
import { upsertTimelineRow } from './upsertTimelineRow'
import { valueToken } from './valueToken'
import { saveInBackground } from '../../../../db/writeTurns'
import {
  type ConsoleValueChange,
  onConsoleValue,
} from '../../console/consoleValueListeners'
import { mixingLogger } from '../../logger'

/** Ms into the recording at a moment; null while paused or before audio comes in. */
export type PositionMs = (epochMs: number) => number | null

/** How often the recording's clock is looked at: where changes made while paused go if it stops paused. */
const TICK_MS = 250

type Observation = {
  address: string
  token: string
  epoch: number
  own: boolean
}
type Pending = Omit<MixerChange, 't'> & { epoch: number }

/**
 * One recording's mixer timeline as it records: the whole console once at the start, then every value change at its
 * time in the recording (pauses left out), throttled so a drag is a few rows. A change made while paused is filed
 * where the recording resumes. Rows are written as they happen, so a crash keeps what was captured.
 */
export class TimelineCapture {
  private scene: Map<string, string[]> | null = null
  /** Seen while the start state was read: applied once it is in. */
  private early: Observation[] = []
  /** Values the scene has no place for. */
  private extra = new Map<string, string>()
  /** Changes made while paused, waiting for the recording to resume. */
  private held: Pending[] = []
  private lastT = 0
  private ended = false
  /** Rows of Church Hub's own writes: named from the change log at the end. */
  readonly ownRows = new Set<number>()
  private readonly schema: SceneSchema
  private readonly throttle = new ChangeThrottle<MixerChange>((change) =>
    this.write(change),
  )
  private readonly unsubscribe: () => void
  private readonly ticker: ReturnType<typeof setInterval>

  constructor(
    readonly recordingId: string,
    private readonly positionMs: PositionMs,
    private readonly family: SceneFamily,
  ) {
    this.schema = getSceneSchema(family)
    this.unsubscribe = onConsoleValue((change) => this.observe(change))
    this.ticker = setInterval(() => this.tick(), TICK_MS)
    this.ticker.unref?.()
  }

  /** Reads the whole console (seconds on an X32) and stores it as the state at 0 ms. */
  async load(driver: ConsoleDriver): Promise<void> {
    const started = Date.now()
    const lines = await driver.getSnapshotScn()
    if (this.ended) return
    this.scene = parseScene(lines)
    const state: TimelineState = {
      family: this.family,
      takenAt: new Date(started).toISOString(),
      readMs: Date.now() - started,
      lines: sceneToLines(this.scene),
    }
    await saveInBackground(() =>
      upsertTimelineRow(this.recordingId, 0, { kind: 'state', data: state }),
    )
    const early = this.early
    this.early = []
    for (const observation of early) this.record(observation)
    mixingLogger.info('Mixer timeline started', {
      recordingId: this.recordingId,
      nodes: this.scene.size,
      readMs: Date.now() - started,
    })
  }

  /** Stops listening and writes what is still waiting. */
  end(): void {
    if (this.ended) return
    this.ended = true
    this.unsubscribe()
    clearInterval(this.ticker)
    if (this.held.length) {
      this.fileHeld(this.positionMs(Date.now()) ?? this.lastT)
    }
    this.throttle.flush()
  }

  private observe({ address, value, own }: ConsoleValueChange): void {
    if (this.ended) return
    const token = valueToken(address, value, this.schema, this.family)
    if (token === null) return
    const observation = { address, token, epoch: Date.now(), own }
    if (this.scene) this.record(observation)
    else this.early.push(observation)
  }

  private record({ address, token, epoch, own }: Observation): void {
    const scene = this.scene as Map<string, string[]>
    const old =
      tokenIn(scene, address, this.schema) ?? this.extra.get(address) ?? null
    if (sameValue(old, token)) return
    if (!applyToScene(scene, address, token, this.schema)) {
      this.extra.set(address, token)
    }
    this.place({
      epoch,
      at: new Date(epoch).toISOString(),
      address,
      name: parameterName(address, this.schema, scene),
      old,
      new: token,
      oldDisplay: displayValue(old, address, this.schema),
      newDisplay: displayValue(token, address, this.schema),
      source: own ? 'church-hub' : 'console',
    })
  }

  private place(pending: Pending): void {
    const t = this.positionMs(pending.epoch)
    if (t === null) {
      this.held.push(pending)
      return
    }
    this.lastT = t
    if (this.held.length) this.fileHeld(t)
    const { epoch: _, ...change } = pending
    this.throttle.push({ ...change, t })
  }

  /**
   * The recording went on at `t` (ms of audio): the changes made while it was paused are filed there, at that frame,
   * not at whenever the next tick comes (up to 250 ms later, more on a busy server).
   */
  resumed(t: number): void {
    this.lastT = t
    if (this.held.length) this.fileHeld(t)
  }

  private tick(): void {
    const t = this.positionMs(Date.now())
    if (t !== null) this.lastT = t
  }

  /** Files the changes made while paused where the recording resumed. */
  private fileHeld(t: number): void {
    const held = this.held
    this.held = []
    for (const { epoch: _, ...change } of held) {
      this.throttle.push({ ...change, t, paused: true })
    }
  }

  private write(change: MixerChange): void {
    // A merged drag point is shown with its own old value.
    const { t, ...rest } = change
    const data: StoredChange = {
      ...rest,
      oldDisplay: displayValue(change.old, change.address, this.schema),
    }
    saveInBackground(() => {
      const id = upsertTimelineRow(this.recordingId, t, {
        kind: 'change',
        data,
      })
      if (change.source === 'church-hub') this.ownRows.add(id)
    }).catch((error: unknown) =>
      mixingLogger.warn('Could not save a mixer change', {
        recordingId: this.recordingId,
        error: String(error),
      }),
    )
  }
}
