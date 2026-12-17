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

/** The line under the workspace that explains what is under the pointer. */
export const infoLineSetting = createPersistedStore<boolean>(
  'mixing-info-line',
  (raw) => (typeof raw === 'boolean' ? raw : true),
)

/** Only the panes someone opened or closed, per view: a default is never stored, so it never leaks to another width. */
export type ToggledPanes = Partial<
  Record<MixingView, Partial<Record<MixingPane, boolean>>>
>

/** The panes open beside each view on a wide screen. */
export const panesSetting = createPersistedStore<ToggledPanes>(
  'mixing-panes',
  (raw) =>
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as ToggledPanes)
      : {},
)
