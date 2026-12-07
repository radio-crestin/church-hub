/**
 * Marks a step of opening a church on the web app in the Performance
 * timeline (`church-hub:<step>`), so a trace, or the e2e speed spec
 * (open-church-speed.spec.ts), shows how long each took.
 */
export function markStep(step: string): void {
  performance.mark(`church-hub:${step}`)
}
