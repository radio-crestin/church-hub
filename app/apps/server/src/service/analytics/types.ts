/** A device's answer to "share anonymous usage data from this device?". */
export type UsageDataAnswer = 'accepted' | 'declined'

/**
 * What analytics.json keeps: the installation's switch (Settings > Privacy,
 * for every device), the installation's random id, and the church
 * computer's own answer (given in its main window) with the random device id
 * it has while that answer is yes. The server and the desktop shell report
 * under that id only while the computer accepted and the switch is on.
 */
export interface AnalyticsConfig {
  enabled: boolean
  installId: string
  computerAnswer?: UsageDataAnswer
  computerDeviceId?: string
}
