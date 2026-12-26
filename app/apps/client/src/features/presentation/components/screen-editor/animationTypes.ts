import type { AnimationType } from '../../types'

/** What moves on its own; the lists show the animations under these names. */
type AnimationGroup = 'slide' | 'line' | 'word' | 'letter'

interface AnimationChoice {
  value: AnimationType
  /** Its name, in screens.animation.types */
  name: string
  group: AnimationGroup
  /** Only brings a text in; it leaves like any other */
  entersOnly?: boolean
}

const whole = (value: AnimationType, name: string): AnimationChoice => ({
  value,
  name,
  group: 'slide',
})

const piecewise =
  (group: AnimationGroup) =>
  (value: AnimationType, name: string): AnimationChoice => ({
    value,
    name,
    group,
    entersOnly: true,
  })
const line = piecewise('line')
const word = piecewise('word')
const letter = piecewise('letter')

/** Every animation a text can be given, calmest first in each group. */
export const ANIMATION_TYPES: AnimationChoice[] = [
  whole('none', 'none'),
  whole('fade', 'fade'),
  whole('slide-left', 'slideLeft'),
  whole('slide-right', 'slideRight'),
  whole('slide-up', 'slideUp'),
  whole('slide-down', 'slideDown'),
  whole('zoom', 'zoom'),
  whole('blur', 'blur'),
  whole('scroll', 'scroll'),
  line('line-by-line', 'lineByLine'),
  line('open-center', 'openCenter'),
  line('zoom-lines', 'zoomLines'),
  line('stretch-lines', 'stretchLines'),
  line('alternate-sides', 'alternateSides'),
  word('word-by-word', 'wordByWord'),
  word('focus-words', 'focusWords'),
  word('light-sweep', 'lightSweep'),
  word('rise-from-line', 'riseFromLine'),
  word('pop-words', 'popWords'),
  word('unfold-words', 'unfoldWords'),
  word('swing-words', 'swingWords'),
  word('bounce-words', 'bounceWords'),
  letter('letter-by-letter', 'letterByLetter'),
  letter('focus-letters', 'focusLetters'),
  letter('letter-wave', 'letterWave'),
  letter('close-spacing', 'closeSpacing'),
  letter('falling-letters', 'fallingLetters'),
  letter('scattered-letters', 'scatteredLetters'),
  letter('typewriter', 'typewriter'),
]
