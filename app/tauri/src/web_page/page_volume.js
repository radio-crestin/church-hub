/**
 * Runs in every frame of a web page on the screens, before the page's own
 * scripts (harden.rs). No system's web view has a volume, only sound on or off,
 * so all that the page plays is turned down here: its videos and sounds, what
 * it makes with Web Audio, and the same in the frames within it. The page goes
 * on reading the volume it set itself, and its own controls work as ever.
 */
;(() => {
  /** How loud the operator wants it, a part of the page's own volume (0-1). */
  let share = 1

  // Videos and sounds.
  const media = HTMLMediaElement.prototype
  const { get, set } = Object.getOwnPropertyDescriptor(media, 'volume')
  /** The volume the page gave each that is turned down here. */
  const own = new WeakMap()
  const known = new Set()
  /** Those the page plays through Web Audio, which is turned down below. */
  const throughAudio = new WeakSet()
  const wanted = (it) =>
    throughAudio.has(it) ? own.get(it) : own.get(it) * share
  const turn = (it) => set.call(it, wanted(it))
  // Linux gives a sound that starts the volume the last one of the app had.
  const keep = ({ target }) => {
    if (Math.abs(get.call(target) - wanted(target)) > 0.01) turn(target)
  }
  const know = (it) => {
    if (own.has(it)) return
    own.set(it, get.call(it))
    known.add(new WeakRef(it))
    it.addEventListener('volumechange', keep)
    turn(it)
  }
  Object.defineProperty(media, 'volume', {
    configurable: true,
    enumerable: true,
    get() {
      return own.get(this) ?? get.call(this)
    },
    set(value) {
      const asked = Number(value)
      // What is no volume is refused as ever.
      if (!(asked >= 0 && asked <= 1)) return set.call(this, value)
      know(this)
      own.set(this, asked)
      turn(this)
    },
  })
  const { play } = media
  media.play = function () {
    know(this)
    return play.call(this)
  }
  // One that plays by itself is known before it is heard: in the page, within a
  // component of the page's, or made by a script and never put in it.
  const listen = (root) => {
    for (const event of ['loadstart', 'play']) {
      root.addEventListener(
        event,
        ({ target }) => target instanceof HTMLMediaElement && know(target),
        true,
      )
    }
  }
  listen(window)
  const { attachShadow } = Element.prototype
  Element.prototype.attachShadow = function (how) {
    const root = attachShadow.call(this, how)
    listen(root)
    return root
  }
  const made = (it) => {
    if (it instanceof HTMLMediaElement) know(it)
    return it
  }
  const { createElement } = Document.prototype
  Document.prototype.createElement = function (...what) {
    return made(createElement.apply(this, what))
  }
  window.Audio = new Proxy(Audio, {
    construct: (...how) => made(Reflect.construct(...how)),
  })

  // Web Audio: a gain of its own before each way out.
  const { connect, disconnect } = AudioNode.prototype
  const gains = new WeakMap()
  const knownGains = new Set()
  /** What stands before `to`, when it is the loudspeakers. */
  const before = (to) => {
    if (!(to instanceof AudioDestinationNode)) return to
    // Not heard, but played later on.
    if (to.context instanceof OfflineAudioContext) return to
    let gain = gains.get(to)
    if (!gain) {
      gain = new GainNode(to.context, { gain: share })
      connect.call(gain, to)
      gains.set(to, gain)
      knownGains.add(new WeakRef(gain))
    }
    return gain
  }
  AudioNode.prototype.connect = function (to, ...how) {
    const answer = connect.call(this, before(to), ...how)
    return to instanceof AudioDestinationNode ? to : answer
  }
  AudioNode.prototype.disconnect = function (...from) {
    const [to, ...how] = from
    if (!(to instanceof AudioNode)) return disconnect.apply(this, from)
    return disconnect.call(this, before(to), ...how)
  }
  const { createMediaElementSource } = AudioContext.prototype
  AudioContext.prototype.createMediaElementSource = function (it) {
    const source = createMediaElementSource.call(this, it)
    know(it)
    throughAudio.add(it)
    turn(it)
    return source
  }

  /** Does `act` with each that is still there. */
  const forEach = (refs, act) => {
    for (const ref of refs) {
      const it = ref.deref()
      if (it) act(it)
      else refs.delete(ref)
    }
  }
  const setVolume = (next) => {
    share = Math.max(0, Math.min(1, next))
    for (const it of document.querySelectorAll('video, audio')) know(it)
    forEach(known, turn)
    forEach(knownGains, (it) => {
      it.gain.value = share
    })
    for (let i = 0; i < window.length; i++) tell(window[i])
  }

  // The frames within it, from other sites too: each asks as it starts.
  const VOLUME = '__churchHubVolume'
  const tell = (frame) => frame.postMessage({ [VOLUME]: share }, '*')
  window.addEventListener(
    'message',
    (event) => {
      const said = event.data?.[VOLUME]
      if (said === undefined) return
      event.stopImmediatePropagation()
      if (said === 'ask') tell(event.source)
      else if (event.source === window.parent) setVolume(Number(said))
    },
    true,
  )
  if (window !== window.top) window.parent.postMessage({ [VOLUME]: 'ask' }, '*')

  // What the desktop app calls (page_volume.rs).
  Object.defineProperty(window, VOLUME, { value: setVolume })
})()
