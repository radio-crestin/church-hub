/**
 * A terminal's raw output, the newest `capacity` bytes, addressed by their
 * absolute offset in the stream (AI Mixing's term_stream Scrollback): a
 * viewer that comes back with its offset gets only what it missed.
 */
export class Scrollback {
  private chunks: Uint8Array[] = []
  private held = 0
  /** The offset of the oldest byte still held. */
  start = 0

  constructor(private readonly capacity: number) {}

  /** The offset just past the newest byte. */
  get end(): number {
    return this.start + this.held
  }

  append(bytes: Uint8Array): void {
    if (bytes.length === 0) return
    this.chunks.push(bytes)
    this.held += bytes.length
    while (this.held > this.capacity) {
      const oldest = this.chunks[0]
      if (!oldest) break
      const over = this.held - this.capacity
      if (oldest.length <= over) {
        this.chunks.shift()
        this.held -= oldest.length
        this.start += oldest.length
      } else {
        this.chunks[0] = oldest.subarray(over)
        this.held -= over
        this.start += over
      }
    }
  }

  /**
   * What a viewer starting at `from` gets: the bytes since it when they are
   * still held (`reset: false`), else everything held after a reset.
   */
  since(from: number | null): {
    offset: number
    reset: boolean
    bytes: Uint8Array
  } {
    const resume = from !== null && from >= this.start && from <= this.end
    const offset = resume ? from : this.start
    return { offset, reset: !resume, bytes: this.slice(offset) }
  }

  private slice(from: number): Uint8Array {
    const out = new Uint8Array(this.end - from)
    let position = this.start
    let written = 0
    for (const chunk of this.chunks) {
      const chunkEnd = position + chunk.length
      if (chunkEnd > from) {
        const part = chunk.subarray(Math.max(0, from - position))
        out.set(part, written)
        written += part.length
      }
      position = chunkEnd
    }
    return out
  }
}
