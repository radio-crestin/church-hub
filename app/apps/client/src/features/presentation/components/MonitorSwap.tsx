import { createLucideIcon } from 'lucide-react'

/**
 * A monitor with two swap arrows: change which screen is shown here. Lucide
 * has none, so it is drawn on its 24px grid around its own `Monitor`, the
 * arrows on whole pixels at the 18px the preview's buttons use.
 */
export const MonitorSwap = createLucideIcon('monitor-swap', [
  ['rect', { x: '2', y: '3', width: '20', height: '14', rx: '2', key: 'rect' }],
  ['path', { d: 'M12 17v4', key: 'neck' }],
  ['path', { d: 'M8 21h8', key: 'foot' }],
  ['path', { d: 'M7 7.33h10', key: 'right' }],
  ['path', { d: 'm15 5.33 2 2-2 2', key: 'right-head' }],
  ['path', { d: 'M17 12.67H7', key: 'left' }],
  ['path', { d: 'm9 10.67-2 2 2 2', key: 'left-head' }],
])
