export type PresentationAutomation =
  | 'start'
  | 'stop'
  | 'appStart'
  | 'days'
  | 'autoplay'

/** The key of what a presentation does by itself: `presentation:start:12`. */
export const presentationKey = (what: PresentationAutomation, id: number) =>
  `presentation:${what}:${id}`
