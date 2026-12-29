import { useConsoleSection } from '../routing-fx/hooks/useConsoleSection'

const SECTION = ['-stat/solo'] as const

/** Whether something is soloed on the console: its headphones hear that, not the mix (`/-stat/solo`). */
export function useSoloIsOn(): boolean {
  const { data } = useConsoleSection(SECTION)
  return data?.find((info) => info.address === '/-stat/solo')?.value === true
}
