import { createPersistedStore } from './createPersistedStore'
import { STRIP_TABS, type StripTab } from './stripTabs'
import type { StripSize } from '../components/strip/ChannelStrip'
import {
  parseTabArrangement,
  type TabArrangement,
} from '../tabs/utils/tabArrangement'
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

/** The desk's tab on this device; the whole desk until someone chooses one. */
export const stripTabSetting = createPersistedStore<StripTab>(
  'mixing-strip-tab',
  (raw) => (STRIP_TABS.includes(raw as StripTab) ? (raw as StripTab) : 'all'),
)

/** Mixer's tabs on this device: their order, and the ones hidden. */
export const tabArrangementSetting = createPersistedStore<TabArrangement>(
  'mixing-tabs',
  parseTabArrangement,
)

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
