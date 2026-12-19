import { MIC_SOURCE_SHAPES } from './micSourceShapes'
import type { MicPlacementUi } from '../types'

/** The source's and the mic's heights above the floor, the usual ones where the agent gave none. */
export function micHeightsCm(ui: MicPlacementUi): {
  source: number
  mic: number
} {
  const source = ui.sourceHeightCm ?? MIC_SOURCE_SHAPES[ui.source].heightCm
  return { source, mic: ui.heightCm ?? source }
}
