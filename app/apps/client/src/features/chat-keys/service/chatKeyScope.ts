/** Where a church's keys are kept on the device: its id, or `local`. */
export function chatKeyScope(churchId: string | null): string {
  return churchId ?? 'local'
}
