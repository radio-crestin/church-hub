import { badgesSvg } from './badgesSvg'
import type { Paint } from './boxFaces'
import type { RoomCamera } from './cameraPresets'
import { fieldSvg } from './fieldSvg'
import type { Highlight } from './findHighlight'
import { legendSvg } from './legendSvg'
import { placedPaints } from './placedPaints'
import { reflectionsSvg } from './reflectionsSvg'
import { EDGE } from './renderColors'
import type { Scene } from './renderTypes'
import { ringsSvg } from './ringsSvg'
import { suggestionsSvg } from './suggestionsSvg'
import { surfacePaints } from './surfacePaints'
import { svgDocument, svgRect, svgText, textWidth } from './svg'
import { svgToPng } from './svgToPng'
import { viewCamera } from './viewCamera'
import type { RoomOverlay } from '../overlay/overlayTypes'

export interface ViewOptions {
  camera: RoomCamera
  width: number
  height: number
  /** Every item's name, not only the highlighted one's. */
  labels: boolean
  /** The item or surface drawn in the selection colour, its name shown. */
  highlight?: Highlight
  /** A line at the bottom left: the room and the view. */
  caption: string
  /** An acoustic view drawn over the room, its legend at the top left. */
  overlay?: RoomOverlay
}

const farthestFirst = (paints: Paint[]) =>
  paints.sort((a, b) => b.depth - a.depth).map((p) => p.svg)

/**
 * The room from one camera as a PNG, drawn like the app's 3D view: the walls
 * facing away cut away, speakers as boxes turned to their aim, mic positions
 * as balls, badges and names floating above them; with an overlay, its
 * surface tint, floor sheet and rings under what is placed, its reflection
 * paths and suggested places over everything, and its legend.
 */
export function renderRoomView(
  scene: Scene,
  options: ViewOptions,
): Promise<Uint8Array> {
  const { width, height, labels, highlight, caption, overlay } = options
  const view = viewCamera(options.camera, width, height)
  const { shell, ghosts, things } = surfacePaints(
    view,
    scene.geometry,
    highlight,
    overlay?.surfaceTint,
  )
  const k = Math.max(1, Math.min(width / 1000, height / 625))
  const captionSize = 12 * k
  return svgToPng(
    svgDocument(width, height, [
      ...farthestFirst(shell),
      overlay?.field ? fieldSvg(view, overlay.field) : '',
      overlay?.rings ? ringsSvg(view, overlay.rings, k) : '',
      ...farthestFirst([...things, ...placedPaints(view, scene, highlight)]),
      ...farthestFirst(ghosts),
      overlay?.reflections ? reflectionsSvg(view, overlay.reflections) : '',
      overlay?.suggestions ? suggestionsSvg(view, overlay.suggestions, k) : '',
      ...badgesSvg(view, scene, { labels, highlight, k }),
      overlay ? legendSvg(overlay.legend, k) : '',
      svgRect(
        0,
        height - 26 * k,
        textWidth(caption, captionSize) + 24 * k,
        26 * k,
        {
          fill: '#ffffff',
          'fill-opacity': 0.85,
        },
      ),
      svgText(
        caption,
        { x: 12 * k, y: height - 9 * k },
        { 'font-size': captionSize, fill: EDGE },
      ),
    ]),
  )
}
