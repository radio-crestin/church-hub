import {
  BoxGeometry,
  BufferGeometry,
  DoubleSide,
  EdgesGeometry,
  Group,
  Line,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Scene,
  SphereGeometry,
} from 'three'

import { boxSurfaces } from './boxSurfaces'
import { surfaceMesh } from './surfaceMesh'
import type { themeColours } from './themeColours'
import { toScene } from './toScene'
import type { Point2, Room } from '../types'

const DEG = Math.PI / 180

/**
 * The room as a three.js scene: its surfaces see-through with their edges,
 * each speaker a box turned and tilted the way it aims (with a line along
 * its aim), each mic position a ball on a stand.
 */
export function buildRoomScene(
  room: Room,
  floor: Point2[],
  colours: ReturnType<typeof themeColours>,
) {
  const scene = new Scene()
  scene.background = colours.background
  const surfaces =
    room.geometry?.surfaces ?? boxSurfaces(floor, room.dimensions?.height ?? 3)

  const fill = new MeshBasicMaterial({
    color: colours.surface,
    transparent: true,
    opacity: 0.35,
    side: DoubleSide,
    depthWrite: false,
  })
  const edge = new LineBasicMaterial({ color: colours.edge })
  for (const surface of surfaces) {
    const mesh = surfaceMesh(surface, fill)
    scene.add(mesh)
    scene.add(new LineSegments(new EdgesGeometry(mesh.geometry), edge))
  }

  const item = new MeshBasicMaterial({ color: colours.item })
  const hint = new LineBasicMaterial({ color: colours.hint })
  for (const speaker of room.speakers) {
    if (!speaker.position) continue
    const box = new Group()
    box.position.copy(toScene(speaker.position))
    box.rotation.order = 'YXZ'
    box.rotation.y = (speaker.aimDeg ?? 0) * DEG
    box.rotation.x = -(speaker.tiltDeg ?? 0) * DEG
    const body = new Mesh(new BoxGeometry(0.36, 0.55, 0.32), item)
    box.add(body)
    box.add(
      new Line(
        new BufferGeometry().setFromPoints([
          toScene({ x: 0, y: 0.16, z: 0 }),
          toScene({ x: 0, y: 1.5, z: 0 }),
        ]),
        hint,
      ),
    )
    scene.add(box)
  }
  for (const mic of room.micPositions) {
    const ball = new Mesh(new SphereGeometry(0.1, 16, 12), item)
    ball.position.copy(toScene(mic.position))
    scene.add(ball)
    scene.add(
      new Line(
        new BufferGeometry().setFromPoints([
          toScene({ ...mic.position, z: 0 }),
          toScene(mic.position),
        ]),
        hint,
      ),
    )
  }
  return scene
}
