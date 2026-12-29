import { useTranslation } from 'react-i18next'

import { THINKING_LEVELS, type ThinkingAgent } from '../thinkingLevels'

/** An agent's thinking levels, each with its name and what it is for. */
export function useThinkingOptions() {
  const { t } = useTranslation('mixing')
  return (agent: ThinkingAgent) =>
    THINKING_LEVELS[agent].map((value) => ({
      value,
      label: t(`agents.thinking.levels.${value}.label`),
      description: t(`agents.thinking.levels.${value}.description`),
    }))
}
