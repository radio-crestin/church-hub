import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Box3, PerspectiveCamera, Vector3, WebGLRenderer } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import type { Point2, Room } from '../../types'
import { buildRoomScene } from '../../view3d/buildRoomScene'
import { themeColours } from '../../view3d/themeColours'

interface Room3dCanvasProps {
  room: Room
  floor: Point2[]
}

/**
 * The room in 3D, turned with a drag and zoomed with a wheel or a pinch.
 * It draws only when the view moves or the room changes, never in a loop.
 */
export default function Room3dCanvas({ room, floor }: Room3dCanvasProps) {
  const { t } = useTranslation('mixing')
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = host.current
    if (!element) return
    const scene = buildRoomScene(room, floor, themeColours())
    const renderer = new WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(window.devicePixelRatio)
    element.appendChild(renderer.domElement)

    const bounds = new Box3().setFromObject(scene)
    const centre = bounds.getCenter(new Vector3())
    const size = bounds.getSize(new Vector3()).length()
    const camera = new PerspectiveCamera(45, 1, 0.05, size * 10)
    // From high behind the seats, looking at the front wall.
    camera.position.set(
      centre.x + size * 0.45,
      centre.y + size * 0.6,
      centre.z + size * 1.05,
    )
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(centre)
    controls.update()

    const draw = () => renderer.render(scene, camera)
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = element
      if (w === 0 || h === 0) return
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      draw()
    }
    controls.addEventListener('change', draw)
    const resize = new ResizeObserver(fit)
    resize.observe(element)
    fit()

    return () => {
      resize.disconnect()
      controls.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [room, floor])

  return (
    <div
      ref={host}
      role="img"
      aria-label={t('rooms.view3d.label', { room: room.name })}
      className="absolute inset-0 touch-none"
      data-testid="room-3d"
    />
  )
}
