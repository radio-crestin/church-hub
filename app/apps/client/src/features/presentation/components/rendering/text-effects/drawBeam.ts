import { spanWhole, type UnitTime } from './spanWhole'

/** The soft light that crosses the text, faded to nothing at its edges. */
const LIGHT =
  'radial-gradient(closest-side, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0.09) 55%, transparent)'
const WIDTH = 26

/** Adds the light to the overlay and sends it across from left to right. */
export function drawBeam(overlay: HTMLElement, time: UnitTime): Animation {
  const beam = document.createElement('span')
  Object.assign(beam.style, {
    position: 'absolute',
    top: '-6%',
    left: '0',
    width: `${WIDTH}%`,
    height: '112%',
    background: LIGHT,
    opacity: '0',
  })
  overlay.append(beam)
  const at = (percent: number) =>
    `translateX(${(percent / WIDTH) * 100}%) skewX(-14deg)`
  const frames = [
    { opacity: 0, transform: at(-WIDTH), offset: 0.15 },
    { opacity: 1, transform: at(10), offset: 0.35 },
    { opacity: 1, transform: at(60), offset: 0.7 },
    { opacity: 0, transform: at(100), offset: 0.95 },
  ]
  return beam.animate(spanWhole(frames, 'linear', time), time.totalMs)
}
