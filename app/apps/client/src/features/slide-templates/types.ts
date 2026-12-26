import type {
  ContentConfigMap,
  NextSlideSectionConfig,
  ScreenGlobalSettings,
} from '~/features/presentation/types'

/** One layout per slide kind. */
export type TemplateLayouts = {
  [K in keyof ContentConfigMap]: ContentConfigMap[K]
}

/** When a moving background is meant to be sung over; `any`: every Sunday. */
export type ThemeSeason =
  | 'christmas'
  | 'easter'
  | 'pentecost'
  | 'harvest'
  | 'any'

/** A slide template (CH-184): how every kind of slide looks. */
export interface SlideTemplate {
  id: number
  name: string
  /** Set on the designs that ship with the app: read-only. */
  bundledKey: string | null
  /** The church season its moving background is for; null: not one of those. */
  season: ThemeSeason | null
  /** The presentation whose own theme this is; null: a shared theme. */
  scheduleId: number | null
  /** The design canvas in px. */
  width: number
  height: number
  layouts: TemplateLayouts
  globalSettings: ScreenGlobalSettings
  nextSlide: NextSlideSectionConfig
  sortOrder: number
  createdAt: number
  updatedAt: number
}

/** Who draws with a template. */
export interface TemplateUsage {
  screens: { id: number; name: string }[]
  sceneScreens: { id: number; name: string; obsSceneName: string }[]
  presentations: { id: number; title: string }[]
}

export type SlideTemplateWithUsage = SlideTemplate & { usage: TemplateUsage }

export type SaveSlideTemplateInput = Partial<
  Pick<
    SlideTemplate,
    'name' | 'width' | 'height' | 'layouts' | 'globalSettings' | 'nextSlide'
  >
>
