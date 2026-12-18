/** The voice isolator's download while it runs, and why the last one failed. */
export const installState: {
  running: Promise<void> | null
  error: string | null
} = { running: null, error: null }
