export {
  getAnalyticsConfig,
  upsertAnalyticsEnabled,
  upsertComputerAnswer,
} from './analyticsConfig'
export { scrubForAnalytics, scrubValueForAnalytics } from './scrubForAnalytics'
export { routeOf } from './scrubSecrets'
export type { AnalyticsConfig, UsageDataAnswer } from './types'
