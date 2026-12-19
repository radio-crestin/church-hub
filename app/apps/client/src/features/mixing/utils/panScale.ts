import { linearScale } from './valueScale'

/** A pan, -100 (left) to 100 (right): ten steps each side, so a drag or an arrow key moves it by 10, Shift by 1. */
export const PAN_SCALE = linearScale(-100, 100, 10)
