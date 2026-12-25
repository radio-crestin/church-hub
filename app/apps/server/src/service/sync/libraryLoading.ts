import { broadcastLibraryLoading } from '../../websocket'

/**
 * What this database is still filling in behind the pages it already
 * answers: the church's library (a browser's first sync), the Church Hub
 * song library past its first songs (a guest's or the demo's start) and
 * the Bible (its seed). The pages say so instead of showing an empty list
 * as final, and refresh once it arrived. Always false on the church PC.
 */
export interface LibraryLoading {
  church: boolean
  songs: boolean
  bible: boolean
  /** The last try got nowhere (no internet): it is tried again by itself. */
  isStuck: boolean
}

let state: LibraryLoading = {
  church: false,
  songs: false,
  bible: false,
  isStuck: false,
}

export const getLibraryLoading = (): LibraryLoading => state

/** Changes what is still loading and tells every page (library_loading). */
export function setLibraryLoading(change: Partial<LibraryLoading>): void {
  state = { ...state, ...change }
  broadcastLibraryLoading(state)
}
