import { createPersistedStore } from './createPersistedStore'
import { type OpenPanes, parseOpenPanes } from './openPanes'
import { STRIP_TABS, type StripTab } from './stripTabs'
import type { StripSize } from '../components/strip/ChannelStrip'
import {
  parseTabArrangement,
  type TabArrangement,
} from '../tabs/utils/tabArrangement'

export const STRIP_SIZES: StripSize[] = ['compact', 'standard', 'tall']

/** How much each strip shows on a computer; a phone always shows compact strips. */
export const stripSizeSetting = createPersistedStore<StripSize>(
  'mixing-strip-size',
  (raw) =>
    STRIP_SIZES.includes(raw as StripSize) ? (raw as StripSize) : 'standard',
  { isSameInWindows: true },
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
  { isSameInWindows: true },
)

/** The panes open around each of Mixer's pages on a wide screen. */
export const openPanesSetting = createPersistedStore<OpenPanes>(
  'mixing-open-panes',
  parseOpenPanes,
)
