import { changeScreens } from '~/features/presentation/service/presentation'
import type { PresentationState } from '~/features/presentation/types'
import type { CountdownConfig } from '../types'

const PATH = '/api/countdown'

/** Other settings, a pause, or some seconds more or less. */
export interface CountdownChange {
  config?: CountdownConfig
  paused?: boolean
  addSeconds?: number
}

/** Shows a countdown on its own, without a presentation. */
export const showCountdown = (
  config: CountdownConfig,
): Promise<PresentationState> => changeScreens(PATH, { config })

/** Changes the countdown on the screens. */
export const changeCountdown = (
  change: CountdownChange,
): Promise<PresentationState> => changeScreens(PATH, change, 'PATCH')

/** Takes the countdown off the screens. */
export const stopCountdown = (): Promise<PresentationState> =>
  changeScreens(PATH, undefined, 'DELETE')
