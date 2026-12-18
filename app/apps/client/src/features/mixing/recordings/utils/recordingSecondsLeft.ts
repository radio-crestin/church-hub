/** 24-bit WAV: three bytes a sample. */
const BYTES_PER_SAMPLE = 3

/** How long `freeBytes` lasts recording `tracks` tracks at `sampleRate`, in seconds. */
export function recordingSecondsLeft(
  freeBytes: number,
  tracks: number,
  sampleRate = 48000,
): number {
  return Math.floor(
    freeBytes / Math.max(1, sampleRate * BYTES_PER_SAMPLE * tracks),
  )
}
