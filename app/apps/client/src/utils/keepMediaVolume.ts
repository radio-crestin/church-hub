/**
 * Every video and sound of the app plays at the volume the app gave it. On
 * Linux the system gives one that starts the volume the last one had, whatever
 * page it was in: after a web page turned down to 10%, a slide's video would
 * play at 10% too. Call it once, at startup, before anything plays.
 */
export function keepMediaVolume(): void {
  const media = HTMLMediaElement.prototype
  const native = Object.getOwnPropertyDescriptor(media, 'volume')
  if (!native?.get || !native.set) return
  const { get, set } = native
  const given = new WeakMap<HTMLMediaElement, number>()
  Object.defineProperty(media, 'volume', {
    ...native,
    set(this: HTMLMediaElement, volume: number) {
      // Throws for what is no volume.
      set.call(this, volume)
      given.set(this, volume)
    },
  })
  const keep = ({ target }: Event) => {
    if (!(target instanceof HTMLMediaElement)) return
    const volume = given.get(target) ?? 1
    if (Math.abs(get.call(target) - volume) > 0.01) set.call(target, volume)
  }
  window.addEventListener('volumechange', keep, true)
}
