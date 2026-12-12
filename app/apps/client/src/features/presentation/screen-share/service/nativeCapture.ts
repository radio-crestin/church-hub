import { Channel, invoke } from '@tauri-apps/api/core'

import type { VideoElementConfig } from '../../types'

type ObjectFit = VideoElementConfig['objectFit']

/** A screen or window the desktop app can capture (Rust list_sources.rs). */
export interface CaptureSource {
  id: string
  kind: 'monitor' | 'window'
  name: string
  appName: string | null
  width: number
  height: number
}

/** A source's preview: a JPEG data URL, or null when it couldn't be taken in time. */
export interface CaptureThumbnail {
  id: string
  url: string | null
}

/** Emitted by Rust when the shared window or screen goes away. */
export const CAPTURE_ENDED_EVENT = 'screen-capture-ended'

/** Lists every screen and window at once; their previews then arrive one by one. */
export function listCaptureSources(
  onThumbnail: (thumbnail: CaptureThumbnail) => void,
): Promise<CaptureSource[]> {
  return invoke<CaptureSource[]>('screen_capture_sources', {
    onThumbnail: new Channel<CaptureThumbnail>(onThumbnail),
  })
}

/** What Rust fails a capture with when macOS's screen-recording permission is missing. */
export const PERMISSION_DENIED = 'screen-recording-permission'

/** Captures at the source's own refresh rate (up to 60 fps), as it changes. */
export function startNativeCapture(
  sourceId: string,
  token: string,
): Promise<void> {
  return invoke('screen_capture_start', { sourceId, token })
}

export function stopNativeCapture(): Promise<void> {
  return invoke('screen_capture_stop')
}

/** The share's area in this window's viewport, in CSS pixels. */
export interface SurfaceRect {
  x: number
  y: number
  width: number
  height: number
}

/** true when Rust draws the share with the GPU over `rect`. */
export function showGpuShareSurface(
  rect: SurfaceRect,
  objectFit: ObjectFit,
): Promise<boolean> {
  return invoke<boolean>('screen_share_surface_show', { rect, objectFit })
}

export function hideGpuShareSurface(): Promise<void> {
  return invoke('screen_share_surface_hide')
}
