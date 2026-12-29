const POLICY = 'media-playback-while-not-visible'

/** For an iframe's `allow`: what is in it plays nothing while its page is hidden. */
export const SILENT_WHILE_HIDDEN = `${POLICY} 'none'`

/** Whether this browser does so: Chrome and Edge from 155, not Safari or Firefox. */
export function canSilenceFrames(): boolean {
  const { featurePolicy } = document as Document & {
    featurePolicy?: { features(): string[] }
  }
  return featurePolicy?.features().includes(POLICY) ?? false
}
