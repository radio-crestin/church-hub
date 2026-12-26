import { createPersistedStore } from './createPersistedStore'
import type { StripSize } from '../components/strip/ChannelStrip'
import type { MixingPane, MixingView } from '../types'

export const STRIP_SIZES: StripSize[] = ['compact', 'standard', 'tall']

/** How much each strip shows on a computer; a phone always shows compact strips. */
export const stripSizeSetting = createPersistedStore<StripSize>(
  'mixing-strip-size',
  (raw) =>
    STRIP_SIZES.includes(raw as StripSize) ? (raw as StripSize) : 'standard',
)

/** The virtual mixer the Mixer view last showed; null: the console. */
export const openMixerSetting = createPersistedStore<string | null>(
  'mixing-open-mixer',
  (raw) => (typeof raw === 'string' && raw ? raw : null),
)

/** The control bar's groups of buttons that can be hidden (the Mixer view's). */
export const BAR_SECTIONS = ['muteGroups', 'spill'] as const
export type BarSection = (typeof BAR_SECTIONS)[number]

/** Which of the control bar's groups show; both until someone hides one. */
export const barSectionsSetting = createPersistedStore<
  Record<BarSection, boolean>
>('mixing-bar-sections', (raw) => {
  const stored = (raw ?? {}) as Partial<Record<BarSection, unknown>>
  return {
    muteGroups: stored.muteGroups !== false,
    spill: stored.spill !== false,
  }
})

/** Only the panes someone opened or closed, per view: a default is never stored, so it never leaks to another width. */
export type ToggledPanes = Partial<
  Record<MixingView, Partial<Record<MixingPane, boolean>>>
>

const parseToggledPanes = (raw: unknown): ToggledPanes =>
  raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as ToggledPanes)
    : {}

/** The panes open beside each view on a wide screen. */
export const panesSetting = createPersistedStore<ToggledPanes>(
  'mixing-panes',
  parseToggledPanes,
)

/** The panes that have a tab beside each view on a phone or a narrow window. */
export const paneTabsSetting = createPersistedStore<ToggledPanes>(
  'mixing-pane-tabs',
  parseToggledPanes,
)
