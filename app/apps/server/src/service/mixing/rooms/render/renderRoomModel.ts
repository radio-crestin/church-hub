import { perspectivePanelSvg } from './perspectivePanelSvg'
import { planPanelSvg } from './planPanelSvg'
import { INK } from './renderColors'
import type { Box, Scene } from './renderTypes'
import { sectionPanelSvg } from './sectionPanelSvg'
import { svgDocument, svgLine, svgRect, svgText } from './svg'
import { svgToPng } from './svgToPng'

const PANEL_W = 820
const PANEL_H = 600
const HEADER = 40

/**
 * The room's model as one PNG of four panels: two cut-away 3D views, the plan
 * coloured by ceiling height and a side section, with the speakers, mic
 * positions and markers in each, so an agent can check the shape it set.
 */
export function renderRoomModel(
  scene: Scene,
  roomName: string,
): Promise<Uint8Array> {
  const s = scene.geometry.stats
  const width = PANEL_W * 2
  const height = HEADER + PANEL_H * 2
  const panel = (col: number, row: number): Box => ({
    x: col * PANEL_W,
    y: HEADER + row * PANEL_H,
    w: PANEL_W,
    h: PANEL_H,
  })
  const frame = { fill: 'none', stroke: '#e2e8f0', 'stroke-width': 2 }
  const summary = `${roomName}: ${s.volumeM3.toFixed(1)} m³, floor ${s.floorAreaM2.toFixed(1)} m², ceiling ${s.minHeightM.toFixed(2)}–${s.maxHeightM.toFixed(2)} m`
  return svgToPng(
    svgDocument(width, height, [
      svgText(
        summary,
        { x: 14, y: 28 },
        { 'font-size': 18, 'font-weight': 600, fill: INK },
      ),
      ...perspectivePanelSvg(
        scene,
        panel(0, 0),
        { x: 0.45, y: 1, z: 0.75 },
        '3D from behind the listening position',
      ),
      ...perspectivePanelSvg(
        scene,
        panel(1, 0),
        { x: -0.8, y: -0.7, z: 0.8 },
        '3D from the front-left corner',
      ),
      ...planPanelSvg(scene, panel(0, 1)),
      ...sectionPanelSvg(scene, panel(1, 1)),
      svgRect(0, HEADER, PANEL_W, PANEL_H * 2, frame),
      svgRect(PANEL_W, HEADER, PANEL_W, PANEL_H * 2, frame),
      svgLine(
        { x: 0, y: HEADER + PANEL_H },
        { x: width, y: HEADER + PANEL_H },
        frame,
      ),
    ]),
  )
}
