import { ImageOff, VideoOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { MediaProblem } from '../service'

interface MediaUnavailableProps {
  kind: 'image' | 'video'
  /** Why, when it is known. */
  problem?: MediaProblem
  /**
   * `fill`: over its whole box, with why; `tile`: a thumbnail's, the icon
   * alone (why is spoken and on hover); `label`: a small one in the corner,
   * over a background.
   */
  size?: 'fill' | 'tile' | 'label'
}

/**
 * Where a picture or video would be, when this device can't load it (a
 * phone with the church PC off, a file the PC didn't publish, a broken
 * one): says so, quietly, instead of an empty or broken frame.
 */
export function MediaUnavailable({
  kind,
  problem,
  size = 'fill',
}: MediaUnavailableProps) {
  const { t } = useTranslation('presentation')
  const Icon = kind === 'video' ? VideoOff : ImageOff
  const label = t(`screens.background.unavailable.${kind}`)
  const why = t(
    problem
      ? `screens.background.unavailable.why.${problem}`
      : 'screens.background.unavailable.hint',
  )
  const props = {
    'data-testid': 'media-unavailable',
    'data-media-kind': kind,
    'data-problem': problem,
    role: 'img',
    'aria-label': `${label}. ${why}`,
  }

  if (size === 'label') {
    return (
      <div
        {...props}
        data-tooltip={why}
        className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-md bg-panel/90 px-2 py-1 text-xs text-fg-hint"
      >
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
      </div>
    )
  }
  if (size === 'tile') {
    return (
      <div
        {...props}
        data-tooltip={why}
        className="absolute inset-0 flex items-center justify-center bg-field text-fg-hint"
      >
        <Icon className="size-6 shrink-0" strokeWidth={1.5} aria-hidden />
      </div>
    )
  }
  return (
    <div
      {...props}
      className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-field p-4 text-center text-fg-hint"
    >
      <Icon className="size-8 shrink-0" aria-hidden />
      <span className="text-sm font-medium text-fg">{label}</span>
      <span className="max-w-sm text-xs">{why}</span>
    </div>
  )
}
