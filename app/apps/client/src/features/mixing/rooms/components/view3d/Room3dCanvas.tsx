import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Box3, PerspectiveCamera, type Scene, Vector3 } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { useThemeVersion } from '../../../terminals/hooks/useThemeVersion'
import type { Point2, Room } from '../../types'
import { buildRoomScene } from '../../view3d/buildRoomScene'
import { createRenderer } from '../../view3d/createRenderer'
import { disposeScene } from '../../view3d/disposeScene'
import { themeColours } from '../../view3d/themeColours'

interface Room3dCanvasProps {
  room: Room
  floor: Point2[]
}

/** Sharper than this costs a phone's GPU more than it shows. */
const MAX_PIXEL_RATIO = 2

/**
 * The room in 3D, turned with a drag and zoomed with a wheel or a pinch.
 * It draws only when the view moves or the room changes, never in a loop.
 * One WebGL context per canvas: a room or theme change rebuilds the scene
 * only (browsers cap the contexts a page may hold).
 */
export default function Room3dCanvas({ room, floor }: Room3dCanvasProps) {
  const { t } = useTranslation('mixing')
  const themeVersion = useThemeVersion()
  const host = useRef<HTMLDivElement>(null)
  const show = useRef<(scene: Scene) => void>(undefined)

  useEffect(() => {
    const element = host.current
    if (!element) return
    const renderer = createRenderer()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))
    element.appendChild(renderer.domElement)
    const camera = new PerspectiveCamera(45, 1, 0.05, 1000)
    const controls = new OrbitControls(camera, renderer.domElement)
    let scene: Scene | undefined

    const draw = () => {
      if (scene) renderer.render(scene, camera)
    }
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = element
      if (w === 0 || h === 0) return
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      draw()
    }
    show.current = (next) => {
      scene = next
      const bounds = new Box3().setFromObject(next)
      const centre = bounds.getCenter(new Vector3())
      const size = bounds.getSize(new Vector3()).length()
      camera.far = size * 10
      // From high behind the seats, looking at the front wall.
      camera.position.set(
        centre.x + size * 0.45,
        centre.y + size * 0.6,
        centre.z + size * 1.05,
      )
      camera.updateProjectionMatrix()
      controls.target.copy(centre)
      controls.update()
      draw()
    }
    controls.addEventListener('change', draw)
    const resize = new ResizeObserver(fit)
    resize.observe(element)
    fit()

    return () => {
      show.current = undefined
      resize.disconnect()
      controls.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [])

  // themeVersion: a light/dark switch re-reads the token colours (themeColours).
  useEffect(() => {
    const scene = buildRoomScene(room, floor, themeColours())
    show.current?.(scene)
    return () => disposeScene(scene)
  }, [room, floor, themeVersion])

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
