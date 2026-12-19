import { valueStore } from '../../utils/valueStore'

/** The slot the effects browser adds to: chosen on the Stream view, read by the browser pane beside it. */
export const targetSlot = valueStore<string | null>(null)
