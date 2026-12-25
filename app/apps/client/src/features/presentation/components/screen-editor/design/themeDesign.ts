import { withThemeDuration } from './withThemeDuration'
import { withThemeTransition } from './withThemeTransition'
import { withTransitionsOf } from './withTransitionsOf'
import type {
  AnimationConfig,
  AnimationType,
  ContentType,
  ScreenBackgroundConfig,
  ScreenWithConfigs,
  TextElementConfig,
} from '../../../types'
import { FACTORY_TRANSITIONS } from '../../../utils/factoryTransitions'
import { TYPEWRITER_DURATION } from '../../../utils/typewriterDuration'
import { isTextEffect } from '../../rendering/text-effects/isTextEffect'

/** The slide's own words: lyrics, the verse, an announcement. */
const TEXT_ELEMENTS = ['mainText', 'contentText'] as const
/** What goes with them: the reference, a song's key, title and Amen, a name. */
const ACCENT_ELEMENTS = [
  'referenceText',
  'songKey',
  'amen',
  'songTitle',
  'personLabel',
] as const

/** Songs never type: the congregation sings the words at once. */
const SONG_KINDS = new Set(['song', 'song_first_slide', 'song_last_slide'])

const TYPEWRITER: AnimationConfig = {
  type: 'typewriter',
  duration: TYPEWRITER_DURATION.default,
  delay: 0,
  easing: 'linear',
}

type ElementName =
  | (typeof TEXT_ELEMENTS)[number]
  | (typeof ACCENT_ELEMENTS)[number]

/** A theme's look across all its slides, as the Design panel shows it. */
export interface ThemeDesign {
  textColor: string
  accentColor: string
  textFont: string
  accentFont: string
  shadow: boolean
  background: ScreenBackgroundConfig
  transition: AnimationType
  transitionMs: number
  /** The verses and announcements type themselves in. */
  typewriter: boolean
}

/** One change from the Design panel, applied to every slide. */
export type ThemeDesignChange = Partial<ThemeDesign>

type Layout = Record<string, unknown> & { background?: ScreenBackgroundConfig }

function element(layout: Layout, name: ElementName) {
  return layout[name] as TextElementConfig | undefined
}

/** Read from the song (the slide shown most) and the Bible verse. */
export function readThemeDesign(screen: ScreenWithConfigs): ThemeDesign {
  const song = screen.contentConfigs.song as unknown as Layout
  const bible = screen.contentConfigs.bible as unknown as Layout
  const text = element(song, 'mainText')?.style
  const accent = element(bible, 'referenceText')?.style
  const transition = element(song, 'mainText')?.slideTransitionIn
  return {
    textColor: text?.color ?? '#ffffff',
    accentColor: accent?.color ?? '#ffffff',
    textFont: text?.fontFamily ?? 'Fira Sans',
    accentFont: accent?.fontFamily ?? 'Fira Sans',
    shadow: text?.shadow ?? false,
    background: song.background ?? {
      type: 'color',
      color: '#000000',
      opacity: 1,
    },
    transition: transition?.type ?? 'fade',
    transitionMs: transition?.duration ?? 300,
    typewriter:
      element(bible, 'contentText')?.slideTransitionIn?.type === 'typewriter',
  }
}

function restyleElement(
  config: TextElementConfig,
  change: ThemeDesignChange,
  role: 'text' | 'accent',
  /** The theme as it is, before the change */
  design: ThemeDesign,
): TextElementConfig {
  const color = role === 'text' ? change.textColor : change.accentColor
  const fontFamily = role === 'text' ? change.textFont : change.accentFont
  const style = {
    ...config.style,
    ...(color !== undefined && { color }),
    ...(fontFamily !== undefined && { fontFamily }),
    ...(change.shadow !== undefined && { shadow: change.shadow }),
  }
  const { transition, transitionMs } = change
  if (transition === undefined && transitionMs === undefined) {
    return { ...config, style }
  }
  const restyled = { ...config, style }
  if (transition) {
    return withThemeTransition(restyled, role, transition, transitionMs)
  }
  return transitionMs === undefined
    ? restyled
    : withThemeDuration(restyled, transitionMs, isTextEffect(design.transition))
}

/**
 * How the new slide comes in, matching how the old one leaves: the factory
 * dissolve's own entrance, or the theme's transition when it has its own.
 */
function slideInMatching(out?: AnimationConfig): AnimationConfig {
  const factoryOut = FACTORY_TRANSITIONS.slideTransitionOut
  const isFactory =
    !out ||
    (out.type === factoryOut.type &&
      out.duration === factoryOut.duration &&
      out.easing === factoryOut.easing)
  return isFactory ? FACTORY_TRANSITIONS.slideTransitionIn : out
}

/** The text typed in, or back to the theme's transition. */
function withTypewriter(
  config: TextElementConfig,
  typewriter: boolean,
  { transition, transitionMs }: ThemeDesign,
): TextElementConfig {
  if (typewriter) {
    return { ...config, animationIn: TYPEWRITER, slideTransitionIn: TYPEWRITER }
  }
  const back: TextElementConfig = {
    ...config,
    animationIn: FACTORY_TRANSITIONS.animationIn,
    slideTransitionIn: slideInMatching(config.slideTransitionOut),
  }
  return isTextEffect(transition)
    ? withThemeTransition(back, 'text', transition, transitionMs)
    : back
}

/** The theme with its texts coming and going as they did in `before`. */
export function restoreTransitions(
  screen: ScreenWithConfigs,
  before: ScreenWithConfigs,
): ScreenWithConfigs {
  const contentConfigs = Object.fromEntries(
    Object.entries(screen.contentConfigs).map(([kind, config]) => {
      const layout = { ...(config as unknown as Layout) }
      const was = before.contentConfigs[kind as ContentType] as unknown as
        | Layout
        | undefined
      for (const name of [...TEXT_ELEMENTS, ...ACCENT_ELEMENTS]) {
        const current = element(layout, name)
        if (!current) continue
        layout[name] = withTransitionsOf(current, was && element(was, name))
      }
      return [kind, layout]
    }),
  ) as unknown as ScreenWithConfigs['contentConfigs']
  return { ...screen, contentConfigs }
}

/**
 * The theme with one Design change made on every slide type: its colours,
 * fonts, shadow and transition on every text, and its background on every
 * slide and as the screen's default. What a slide sets beyond these (where
 * its boxes sit, sizes, alignment) stays.
 */
export function applyThemeDesign(
  screen: ScreenWithConfigs,
  change: ThemeDesignChange,
): ScreenWithConfigs {
  const design = readThemeDesign(screen)
  const contentConfigs = Object.fromEntries(
    Object.entries(screen.contentConfigs).map(([kind, config]) => {
      const layout = { ...(config as unknown as Layout) }
      for (const [names, role] of [
        [TEXT_ELEMENTS, 'text'],
        [ACCENT_ELEMENTS, 'accent'],
      ] as const) {
        for (const name of names) {
          const current = element(layout, name)
          if (!current) continue
          const restyled = restyleElement(current, change, role, design)
          const types =
            change.typewriter !== undefined &&
            role === 'text' &&
            !SONG_KINDS.has(kind)
          layout[name] = types
            ? withTypewriter(restyled, change.typewriter as boolean, design)
            : restyled
        }
      }
      if (change.background) layout.background = change.background
      return [kind, layout]
    }),
  ) as unknown as Record<ContentType, unknown>

  return {
    ...screen,
    contentConfigs: contentConfigs as ScreenWithConfigs['contentConfigs'],
    globalSettings: change.background
      ? {
          ...screen.globalSettings,
          defaultBackground: change.background,
        }
      : screen.globalSettings,
  }
}
