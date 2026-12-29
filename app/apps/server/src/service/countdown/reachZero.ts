import { messageHtml } from './messageHtml'
import { saveCountdown } from './saveCountdown'
import { shownCountdown } from './shownCountdown'
import type { ShownCountdown } from './types'
import { createLogger } from '../../utils/logger'
import { executeCommand, getPlayerState } from '../music-player'
import {
  clearTemporaryContent,
  updatePresentationState,
} from '../presentation/presentation-state'
import { putOnScreens } from '../presentation/putOnScreens'
import type { TemporaryContent } from '../presentation/types'
import {
  endPresentationMusic,
  getScheduleAutomationState,
  presentStepAt,
  stepAt,
  stopScheduleAutomation,
} from '../schedule-automation'

const logger = createLogger('countdown')

function endRun() {
  stopScheduleAutomation('its countdown reached zero', { clear: false })
}

/** The presentation step the countdown is shown with, if it is in one. */
function stepOf({ data }: TemporaryContent): {
  scheduleId?: number
  scheduleItemIndex?: number
} {
  if (!('scheduleId' in data)) return {}
  return {
    scheduleId: data.scheduleId,
    scheduleItemIndex: data.scheduleItemIndex,
  }
}

function showMessage(content: TemporaryContent, countdown: ShownCountdown) {
  putOnScreens(
    updatePresentationState({
      temporaryContent: {
        type: 'announcement',
        data: {
          content: messageHtml(countdown.config.message),
          ...stepOf(content),
        },
        countdown,
      },
    }),
  )
}

/**
 * A countdown slide goes on: its presentation's next slide, else nothing. A web
 * page never goes up by itself: the zero stays until a person moves on to it.
 */
async function goOn(content: TemporaryContent) {
  const { scheduleId, scheduleItemIndex = 0 } = stepOf(content)
  // Running by itself, its runner puts the next one up.
  const run = getScheduleAutomationState()
  if (run.running && run.scheduleId === scheduleId) return
  const nextIndex = scheduleItemIndex + 1
  if (
    scheduleId !== undefined &&
    stepAt(scheduleId, nextIndex)?.type === 'web_page'
  )
    return
  const next =
    scheduleId !== undefined && (await presentStepAt(scheduleId, nextIndex))
  if (!next) putOnScreens(clearTemporaryContent())
}

function fadeMusicOut() {
  // Going round again, the presentation does not start it once more.
  if (getScheduleAutomationState().running) endPresentationMusic()
  if (!getPlayerState().isPlaying) return
  // Not awaited: the screens don't wait for the audio server.
  executeCommand({ type: 'stop' }).catch((error) => {
    logger.warning(`Could not fade the music out: ${error}`)
  })
}

/**
 * The countdown on the screens reached zero: what was chosen for it happens,
 * once. Only the one still on the screens gets here (followCountdown), so
 * nothing put up in its place is ever replaced.
 */
export async function reachZero(): Promise<void> {
  const shown = shownCountdown()
  if (!shown) return
  const { content } = shown
  const { config } = shown.countdown
  const ended: ShownCountdown = { ...shown.countdown, ended: 'zero' }
  logger.info(`Countdown at zero: ${config.atZero}`)

  if (config.fadeMusic) fadeMusicOut()
  switch (config.atZero) {
    case 'message':
      endRun()
      showMessage(content, ended)
      return
    case 'clear':
      endRun()
      putOnScreens(clearTemporaryContent())
      return
    case 'stay':
      if (config.display === 'slide') endRun()
      saveCountdown(ended)
      return
    case 'continue':
      saveCountdown(ended)
      if (config.display === 'slide') await goOn(content)
  }
}
