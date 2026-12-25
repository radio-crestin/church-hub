import { useAnalyticsConsent } from './useAnalyticsConsent'
import { canAskForUsageData } from '../services/canAskForUsageData'

/** Whether this window asks its user to share usage data now (UsageDataPrompt). */
export function useAsksForUsageData(): boolean {
  const { enabled, answer, isLoading } = useAnalyticsConsent()
  return !isLoading && enabled && answer === null && canAskForUsageData()
}
