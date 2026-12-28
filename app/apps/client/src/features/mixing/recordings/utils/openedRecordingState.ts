declare module '@tanstack/react-router' {
  interface HistoryState {
    /** When the recording in the address was opened by its name: its player is brought to the top then, and not when its page only comes back. */
    recordingOpenedAt?: number
  }
}

/** The history state a link to a recording opens it with (useShowWhenOpened). */
export const openedRecordingState = () => ({ recordingOpenedAt: Date.now() })
