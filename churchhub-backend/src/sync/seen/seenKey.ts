/** Where a device's last-seen time is kept (SyncStore `seen`). */
export function seenKey(churchId: string, deviceId: string): string {
  return `seen:${churchId}:${deviceId}`
}
