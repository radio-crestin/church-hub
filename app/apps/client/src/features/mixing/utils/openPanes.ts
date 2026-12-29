import type { MixingPane, MixingView } from '../types'

/** The panes one can open beside each of Mixer's pages: the channel's under the faders, the others at the right. */
export const VIEW_PANES: Partial<Record<MixingView, MixingPane[]>> = {
  mixer: ['detail', 'changes', 'agent'],
  agents: ['guides', 'changes'],
}

/** At the right of a page when nothing else was asked for. */
const FIRST_SIDE_PANE: Partial<Record<MixingView, MixingPane>> = {
  agents: 'guides',
}

/** What someone opened on this device, per page: a pane is closed until then. */
export type OpenPanes = Partial<
  Record<MixingView, { detail?: boolean; side?: MixingPane | null }>
>

export const parseOpenPanes = (raw: unknown): OpenPanes =>
  raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as OpenPanes)
    : {}

/** The panes open around a page on a wide screen: at most the channel's and one at the right. */
export function panesOpenIn(view: MixingView, chosen: OpenPanes): MixingPane[] {
  const offered = VIEW_PANES[view] ?? []
  const { detail, side } = chosen[view] ?? {}
  return offered.filter((pane) =>
    pane === 'detail'
      ? !!detail
      : pane === (side ?? FIRST_SIDE_PANE[view] ?? null),
  )
}

/** With a pane opened or closed; one at the right takes the other's place. */
export function withPane(
  chosen: OpenPanes,
  view: MixingView,
  pane: MixingPane,
  open: boolean,
): OpenPanes {
  if (!VIEW_PANES[view]?.includes(pane)) return chosen
  const now = chosen[view] ?? {}
  if (pane === 'detail') return { ...chosen, [view]: { ...now, detail: open } }
  const isSide = panesOpenIn(view, chosen).includes(pane)
  if (!open && !isSide) return chosen
  return { ...chosen, [view]: { ...now, side: open ? pane : null } }
}
