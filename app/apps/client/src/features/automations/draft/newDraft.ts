import type { Draft } from './types'

const SUNDAY_MORNING = { days: [0], from: '09:30' }

/** An automation nobody has said anything about yet. */
export const newDraft = (): Draft => ({
  when: null,
  act: null,
  scenes: [],
  songs: [],
  content: null,
  event: null,
  startOn: SUNDAY_MORNING,
  mixer: null,
  values: [],
  atEnd: 'restore',
  presentation: null,
  scene: null,
})
