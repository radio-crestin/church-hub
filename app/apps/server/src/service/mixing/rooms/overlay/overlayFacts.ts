import type { OverlayKind, RoomOverlay } from './overlayTypes'

/** The overlay in words for room_screenshot's text: which view is drawn, its legend and what it found. */
export function overlayFacts(
  kind: OverlayKind,
  overlay: RoomOverlay | undefined,
): Record<string, unknown> {
  if (kind === 'none') return { kind }
  if (!overlay) {
    return {
      kind,
      note: 'nothing drawn: the prediction has nothing for this view (reflections need a placed speaker and the mic position it serves)',
    }
  }
  return { kind, title: overlay.legend.title, ...overlay.facts }
}
