import type { ComponentProps } from 'react'

import type { ChapterScene, Device } from './chapters'
import { RoomDevice } from './RoomDevice'

/** YouTube's player describes itself; every other device, `screens`. */
const isDescribed = (device: Device) => device.kind !== 'youtube'

/**
 * A chapter's moment in the hero's dim room, on the devices it happens on:
 * the app's real screens, `screens` describing them back to front.
 */
export function StoryScene({
  scene,
  screens,
  className = '',
  ...figure
}: { scene: ChapterScene; screens: string[] } & ComponentProps<'figure'>) {
  const { devices } = scene
  if (devices.filter(isDescribed).length !== screens.length)
    throw new Error(`${scene.id}: one description for each screen`)
  return (
    <figure
      className={`story-room ${className}`}
      data-layout={scene.layout}
      {...figure}
    >
      {devices.map((device, index) => (
        <RoomDevice
          key={`${device.kind}-${index}`}
          device={device}
          alt={
            screens[devices.slice(0, index).filter(isDescribed).length] ?? ''
          }
        />
      ))}
    </figure>
  )
}
