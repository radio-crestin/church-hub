import { expect, type Page } from '@playwright/test'

/**
 * What a page really plays: every node its audio contexts connect to the
 * speakers is measured on the way there. Call it before the page loads.
 */
export async function measureSpeakers(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { heardPeakDb: () => number }
    let taps: AnalyserNode[] = []
    const connect = AudioNode.prototype.connect as (
      this: AudioNode,
      to: AudioNode | AudioParam,
      ...rest: number[]
    ) => AudioNode
    AudioNode.prototype.connect = function (
      this: AudioNode,
      to: AudioNode,
      ...rest: number[]
    ) {
      if (to === this.context.destination) {
        const tap = this.context.createAnalyser()
        tap.fftSize = 32768
        connect.call(this, tap)
        taps.push(tap)
      }
      return connect.call(this, to, ...rest)
    } as typeof AudioNode.prototype.connect
    // The loudest sample of the last 0.7 s, of the contexts running now.
    w.heardPeakDb = () => {
      taps = taps.filter((tap) => tap.context.state !== 'closed')
      let peak = 0
      for (const tap of taps) {
        if (tap.context.state !== 'running') continue
        const samples = new Float32Array(tap.fftSize)
        tap.getFloatTimeDomainData(samples)
        for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
      }
      return peak > 0 ? 20 * Math.log10(peak) : -200
    }
  })
}

export const heardPeakDb = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { heardPeakDb: () => number }).heardPeakDb(),
  )

/** The page plays sound (the practice band's quietest mix peaks near -45 dB). */
export async function expectHeard(page: Page) {
  await expect
    .poll(() => heardPeakDb(page), { timeout: 15_000 })
    .toBeGreaterThan(-60)
}

export async function expectNothingHeard(page: Page) {
  await expect.poll(() => heardPeakDb(page)).toBeLessThan(-90)
}
