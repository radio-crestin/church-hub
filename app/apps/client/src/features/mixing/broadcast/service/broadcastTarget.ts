import { valueStore } from '../../utils/valueStore'

/** The broadcast strip the effects browser adds to (its `at` name), while the desk is open; null otherwise. */
export const broadcastTarget = valueStore<string | null>(null)
