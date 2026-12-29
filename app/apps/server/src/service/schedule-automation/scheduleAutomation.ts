import { buildScheduleSteps, type ScheduleStep } from './buildScheduleSteps'
import { coveringCountdown } from './coveringCountdown'
import {
  endItemMidi,
  itemMidiPosition,
  itemMidiStartedAt,
  startItemMidi,
  withPlayedMidi,
} from './itemMidiPlayback'
import {
  allowPresentationMusic,
  forgetPresentationMusic,
  playMusicOnly,
} from './musicCue'
import { midiStepTimes, nextMidiStep } from './nextMidiStep'
import { presentScheduleStep } from './presentScheduleStep'
import { repickSchedule } from './repickSchedule'
import { runStepSeconds } from './runStepSeconds'
import type { ScheduleAutomationState } from './types'
import { withAutoplayHere } from './withAutoplayHere'
import { createLogger } from '../../utils/logger'
import {
  broadcastPresentationState,
  broadcastScheduleAutomation,
} from '../../websocket'
import { dropCountdown } from '../countdown/dropCountdown'
import { goalMoment } from '../countdown/goalMoment'
import { countsOverSlides, shownCountdown } from '../countdown/shownCountdown'
import type { CountdownConfig } from '../countdown/types'
import { executeCommand, isPlayerAvailable } from '../music-player'
import {
  clearTemporaryContent,
  getPresentationState,
} from '../presentation/presentation-state'
import { flattenScheduleItems } from '../schedules/flattenScheduleItems'
import { getScheduleById } from '../schedules/getSchedules'
import { prepareScheduleMidi } from '../schedules/prepareScheduleMidi'
import type { Schedule, ScheduleItem } from '../schedules/types'
import { endScreenShareSession } from '../screen-share/session'

const logger = createLogger('schedule-automation')

/** How often the runner checks whether the next step is due. */
const TICK_MS = 250

let state: ScheduleAutomationState = { running: false }
let timer: ReturnType<typeof setInterval> | null = null
/** A step being put up; ticks wait for it instead of piling up. */
let busy = false
/** The running order the step on screen was put up from. */
let runSteps: ScheduleStep[] = []

export function getScheduleAutomationState(): ScheduleAutomationState {
  return state
}

function setState(next: ScheduleAutomationState) {
  state = next
  broadcastScheduleAutomation(state)
}

/** The presentation step on the projector right now, if one is. */
function liveStep(): { scheduleId?: number; stepIndex?: number } {
  const data = getPresentationState().temporaryContent?.data
  if (!data || !('scheduleId' in data)) return {}
  return { scheduleId: data.scheduleId, stepIndex: data.scheduleItemIndex }
}

/** The presentation on the projector right now, running or not. */
export function liveScheduleId(): number | undefined {
  return state.running ? state.scheduleId : liveStep().scheduleId
}

function stopTimer() {
  if (timer) clearInterval(timer)
  timer = null
}

/**
 * Stops the run. `clear` also takes its content off the screens (Stop, or the
 * end of a run that does not loop); an operator taking over leaves theirs up.
 */
export function stopScheduleAutomation(
  reason: string,
  { clear }: { clear: boolean },
): ScheduleAutomationState {
  stopTimer()
  if (!state.running) return state
  logger.info(`Presentation ${state.scheduleId} stopped: ${reason}`)
  allowPresentationMusic()
  // An operator taking over leaves the music playing too.
  endItemMidi({ stop: clear }).catch((error) => {
    logger.warning(`Could not stop the MIDI audio: ${error}`)
  })
  if (clear && liveStep().scheduleId === state.scheduleId) {
    broadcastPresentationState(clearTemporaryContent())
  }
  setState({ running: false })
  return state
}

/**
 * Autoplay was switched off or paused in Automations: what goes on by itself
 * (this presentation, or whichever runs) stays on its slide. A MIDI item
 * goes on, as its slides follow its music.
 */
export function haltAutoplay(scheduleId?: number): void {
  if (!state.running) return
  if (scheduleId !== undefined && state.scheduleId !== scheduleId) return
  if (runSteps[state.stepIndex]?.item.midi) return
  stopScheduleAutomation('its autoplay was switched off', { clear: false })
}

/**
 * Takes a presentation off: stops its run, or, one shown without autoplay,
 * clears its step from the screens.
 */
export function stopSchedule(scheduleId: number, reason: string): void {
  if (state.running && state.scheduleId === scheduleId) {
    stopScheduleAutomation(reason, { clear: true })
  } else if (liveStep().scheduleId === scheduleId) {
    logger.info(`Presentation ${scheduleId} taken off: ${reason}`)
    broadcastPresentationState(clearTemporaryContent())
  }
}

async function setMusicVolume(volume: number | null) {
  if (volume === null || !isPlayerAvailable()) return
  try {
    await executeCommand({ type: 'volume', level: volume })
  } catch (error) {
    logger.warning(`Could not set the music volume: ${error}`)
  }
}

/**
 * Puts a step up; a step of a MIDI item starts its music (rendered first the
 * first time), whose position then moves the item's slides on.
 */
async function presentStep(
  scheduleId: number,
  items: ScheduleItem[],
  steps: ScheduleStep[],
  stepIndex: number,
) {
  const step = steps[stepIndex] as ScheduleStep
  runSteps = steps
  broadcastPresentationState(
    await presentScheduleStep(scheduleId, items, step, stepIndex),
  )
  if (step.item.midi) await startItemMidi(step.item)
  else await endItemMidi({ stop: false })
}

/** A countdown's own slide stays up until it has done what it does at zero. */
function countdownHolds(step: ScheduleStep | undefined): boolean {
  return step?.type === 'countdown' && !shownCountdown()?.countdown.ended
}

/**
 * The next step to show from `stepIndex`: a countdown that only makes way for
 * the next slide has nothing to show once its time of day has passed, and a
 * web page never goes on the screens by itself.
 */
function nextToShow(steps: ScheduleStep[], stepIndex: number): number {
  const next = steps.findIndex((step, index) => {
    if (index < stepIndex || step.type === 'web_page') return false
    const config = step.item.itemConfig as CountdownConfig | null
    return !(
      step.type === 'countdown' &&
      config?.until === 'time' &&
      config.atZero === 'continue' &&
      goalMoment(config) <= Date.now()
    )
  })
  return next === -1 ? steps.length : next
}

/** Where a run at its end goes on: the slides under a countdown still counting. */
function firstStepUnderCountdown(
  items: ScheduleItem[],
  steps: ScheduleStep[],
): number {
  return coveringCountdown(items, steps, steps.length - 1)?.firstStepIndex ?? 0
}

/**
 * How long a step stays up and when the next goes up: a MIDI item's slides
 * by their times in the music, a countdown until its zero, the others by
 * `runStepSeconds`.
 */
async function stepTiming(
  steps: ScheduleStep[],
  stepIndex: number,
  automation: Schedule['automation'],
  fallbackSeconds: number,
): Promise<{ stepSeconds: number; nextStepAt: number }> {
  const step = steps[stepIndex] as ScheduleStep
  if (step.type === 'countdown') {
    // Up until its zero, wherever it is moved (countdownHolds).
    const endsAt = shownCountdown()?.countdown.endsAt ?? Date.now()
    const left = Math.max(0, endsAt - Date.now())
    return { stepSeconds: Math.round(left / 1000), nextStepAt: endsAt }
  }
  const startedAt = itemMidiStartedAt(step.item)
  if (step.item.midi && startedAt !== null) {
    const times = midiStepTimes(steps, step)
    const start = times[step.index] ?? 0
    const end = times[step.index + 1] ?? step.item.midi.durationSeconds
    return {
      stepSeconds: Math.max(0, Math.round(end - start)),
      nextStepAt: startedAt + end * 1000,
    }
  }
  const seconds = await runStepSeconds(step, {
    ...automation,
    autoplaySeconds: automation.autoplaySeconds ?? fallbackSeconds,
  })
  return { stepSeconds: seconds, nextStepAt: Date.now() + seconds * 1000 }
}

/**
 * Starts a presentation from its first step. With autoplay on, the server
 * then moves it on by itself, each step after its own time (`stepSeconds`),
 * whether or not a page is
 * open, until it is stopped, an operator presents something else (which takes
 * it over), or it ends. A countdown over its slides keeps them going round
 * until its zero. With autoplay off this only puts its first step up,
 * unless that is a MIDI item: its slides then follow its music, and the run
 * ends after it. A web page never goes up by itself: a run starts at the first
 * step that is none, unless a person started it and moves it on themselves.
 */
export async function startScheduleAutomation(
  scheduleId: number,
  { byPerson = false }: { byPerson?: boolean } = {},
): Promise<ScheduleAutomationState> {
  // A new run: new random verses and videos, its music from the start.
  const picked = repickSchedule(scheduleId)
  if (!picked) throw new Error(`Presentation ${scheduleId} not found`)
  const schedule = withAutoplayHere(picked)
  forgetPresentationMusic()
  const steps = buildScheduleSteps(schedule.items)
  const movedByPerson = byPerson && !schedule.automation.autoplaySeconds
  const firstIndex = steps.findIndex(
    ({ type }) => movedByPerson || type !== 'web_page',
  )
  const firstStep = steps[firstIndex]
  if (!firstStep) {
    await setMusicVolume(schedule.automation.musicVolume)
    if (await playMusicOnly(flattenScheduleItems(schedule.items))) return state
    throw new Error(`Presentation ${scheduleId} has nothing to show`)
  }

  stopScheduleAutomation('another presentation started', { clear: false })
  await endItemMidi({ stop: true })
  endScreenShareSession()
  dropCountdown()
  await setMusicVolume(schedule.automation.musicVolume)
  const items = flattenScheduleItems(schedule.items)
  prepareScheduleMidi(items)
  await presentStep(scheduleId, items, steps, firstIndex)

  const { autoplaySeconds, loop } = schedule.automation
  if (!autoplaySeconds && !firstStep.item.midi) return state

  const timing = await stepTiming(
    steps,
    firstIndex,
    schedule.automation,
    autoplaySeconds ?? 0,
  )
  logger.info(
    `Presentation ${scheduleId} running: ${steps.length} steps, ${autoplaySeconds ? `at least ${autoplaySeconds}s each` : 'its MIDI item'}${loop ? ', in a loop' : ''}`,
  )
  setState({
    running: true,
    scheduleId,
    title: schedule.title,
    stepIndex: firstIndex,
    stepCount: steps.length,
    loop,
    ...timing,
  })
  timer = setInterval(() => {
    tick().catch((error) => {
      logger.error(`Presentation step failed: ${error}`)
      stopScheduleAutomation('a step failed', { clear: false })
    })
  }, TICK_MS)
  return state
}

async function tick() {
  if (!state.running || busy) return
  const run = state

  const live = liveStep()
  if (live.scheduleId !== run.scheduleId || live.stepIndex !== run.stepIndex) {
    stopScheduleAutomation('an operator took over', { clear: false })
    return
  }
  const current = runSteps[run.stepIndex]
  if (countdownHolds(current)) return
  const midiNext = current?.item.midi
    ? nextMidiStep(runSteps, run.stepIndex, itemMidiPosition(current.item))
    : null
  // An ended countdown was moved on by its zero, not by the time it had.
  const isDue =
    current?.type === 'countdown' ||
    (current?.item.midi ? midiNext !== null : Date.now() >= run.nextStepAt)
  if (!isDue) return

  busy = true
  try {
    // Read again each step: an edit made while it runs is picked up.
    let schedule = getScheduleById(run.scheduleId)
    let steps = schedule
      ? buildScheduleSteps(schedule.items).map((step) => ({
          ...step,
          item: withPlayedMidi(step.item),
        }))
      : []
    if (!schedule || steps.length === 0) {
      stopScheduleAutomation('the presentation is gone or empty', {
        clear: true,
      })
      return
    }

    let stepIndex = nextToShow(steps, midiNext ?? run.stepIndex + 1)
    if (stepIndex >= steps.length) {
      const counting = countsOverSlides()
      if (!schedule.automation.loop && !counting) {
        stopScheduleAutomation('it reached the end', { clear: true })
        return
      }
      // A new loop picks its random verses and videos again.
      schedule = repickSchedule(run.scheduleId) ?? schedule
      steps = buildScheduleSteps(schedule.items)
      stepIndex = counting
        ? nextToShow(
            steps,
            firstStepUnderCountdown(
              flattenScheduleItems(schedule.items),
              steps,
            ),
          )
        : nextToShow(steps, 0)
      // Nothing but countdowns to a time that passed.
      if (stepIndex >= steps.length) {
        stepIndex = steps.findIndex(({ type }) => type !== 'web_page')
      }
      if (stepIndex === -1) {
        stopScheduleAutomation('only web pages are left in it', { clear: true })
        return
      }
    }
    const step = steps[stepIndex] as ScheduleStep

    await presentStep(
      run.scheduleId,
      flattenScheduleItems(schedule.items),
      steps,
      stepIndex,
    )
    // Autoplay turned off while it runs: finish with the last time it had.
    const timing = await stepTiming(
      steps,
      stepIndex,
      schedule.automation,
      run.stepSeconds,
    )
    // Stopped while the step went up: stay stopped.
    if (!state.running || state.scheduleId !== run.scheduleId) return
    // Without autoplay only a MIDI item runs by itself; after it, it ends.
    const { autoplaySeconds } = withAutoplayHere(schedule).automation
    if (!autoplaySeconds && !step.item.midi) {
      stopScheduleAutomation('its MIDI item ended', { clear: false })
      return
    }
    setState({
      ...run,
      title: schedule.title,
      stepIndex,
      stepCount: steps.length,
      loop: schedule.automation.loop,
      ...timing,
    })
  } finally {
    busy = false
  }
}
