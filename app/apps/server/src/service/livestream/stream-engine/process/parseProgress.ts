export interface FfmpegProgress {
  frame: number
  fps: number | null
}

/**
 * FFmpeg's `-progress` report, one `key=value` per line, a block ending with
 * `progress=continue|end`: its frame count and rate.
 */
export function parseProgress(block: Map<string, string>): FfmpegProgress {
  const number = (key: string) => {
    const value = Number.parseFloat(block.get(key) ?? '')
    return Number.isFinite(value) ? value : null
  }
  return {
    frame: number('frame') ?? 0,
    fps: number('fps'),
  }
}
