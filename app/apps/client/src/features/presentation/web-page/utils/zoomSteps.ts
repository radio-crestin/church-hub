/** A browser's steps, in percent (the server keeps to 30–300). */
const STEPS = [30, 50, 67, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300]

export const nextZoom = (percent: number) =>
  STEPS.find((step) => step > percent) ?? percent

export const previousZoom = (percent: number) =>
  STEPS.findLast((step) => step < percent) ?? percent
