/**
 * Marks a step of opening the web app in the Performance timeline
 * (`church-hub:<step>`), so a trace, or the boot measurements
 * (docs/web-app-boot-measurements.md), show how long each took.
 */
export function markStep(step: string): void {
  performance.mark(`church-hub:${step}`)
}
