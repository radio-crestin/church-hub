/**
 * The gallery files every Church Hub app ships (the desktop app's
 * DEFAULT_BACKGROUND_MEDIA, which the web app ships too), by their fixed
 * ids. They are never uploaded, so never in the bucket nor the quota; a
 * church that deletes one keeps its deletion for good, so it never
 * comes back to its devices.
 */
export const BUILT_IN_MEDIA_IDS: ReadonlySet<string> = new Set([
  'bea7e008-f3d1-4f28-b428-d8ced373f17a.mp4',
])
