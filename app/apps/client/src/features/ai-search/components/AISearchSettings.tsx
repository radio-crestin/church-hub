import { Eye, EyeOff, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Select } from '~/ui/select'
import { useAISearchSettings } from '../hooks'
import type { AISearchConfig, AISearchConfigKey } from '../types'
import { keyForDestination } from '../utils'

const DEFAULT_CONFIG: AISearchConfig = {
  enabled: false,
  provider: 'openai',
  model: 'gpt-5.2',
  apiKey: '',
  baseUrl: '',
  analyzeResults: false,
}

interface AISearchSettingsProps {
  configKey: AISearchConfigKey
}

export function AISearchSettings({ configKey }: AISearchSettingsProps) {
  const { t } = useTranslation('settings')
  const PROVIDERS = [
    { value: 'openai', label: 'OpenAI' },
    { value: 'anthropic', label: 'Anthropic' },
    { value: 'gemini', label: 'Google Gemini' },
    { value: 'custom', label: t('aiProvider.custom') },
  ]
  const { config, isLoading, updateConfig, isUpdating } =
    useAISearchSettings(configKey)
  const [showApiKey, setShowApiKey] = useState(false)
  const [localConfig, setLocalConfig] = useState<AISearchConfig>(DEFAULT_CONFIG)
  const [hasChanges, setHasChanges] = useState(false)

  // Determine i18n key prefix based on config key
  const i18nPrefix =
    configKey === 'bible_ai_search_config'
      ? 'sections.bibleAiSearch'
      : 'sections.aiSearch'

  // Sync local state with fetched config
  useEffectOnChange(() => {
    if (config) {
      setLocalConfig(config)
    }
  }, [config])

  // Track changes
  useEffect(() => {
    if (!config) {
      setHasChanges(localConfig.apiKey !== '')
      return
    }
    const changed =
      localConfig.enabled !== config.enabled ||
      localConfig.provider !== config.provider ||
      localConfig.model !== config.model ||
      localConfig.apiKey !== config.apiKey ||
      localConfig.baseUrl !== config.baseUrl ||
      localConfig.analyzeResults !== config.analyzeResults
    setHasChanges(changed)
  }, [localConfig, config])

  const handleSave = async () => {
    await updateConfig(localConfig)
    setHasChanges(false)
  }

  const updateField = <K extends keyof AISearchConfig>(
    field: K,
    value: AISearchConfig[K],
  ) => {
    setLocalConfig((prev) => {
      const next = { ...prev, [field]: value }
      return field === 'provider' || field === 'baseUrl'
        ? keyForDestination(next, config)
        : next
    })
  }

  if (isLoading) {
    return (
      <div className="bg-panel rounded-xl p-4 sm:p-6 border border-line animate-pulse">
        <div className="h-6 w-32 bg-field rounded mb-4" />
        <div className="space-y-3">
          <div className="h-10 bg-field rounded" />
          <div className="h-10 bg-field rounded" />
        </div>
      </div>
    )
  }

  return (
    <div className="bg-panel rounded-xl p-4 sm:p-6 border border-line space-y-6">
      <div>
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="w-5 h-5 text-fg" strokeWidth={1.5} />
          <h3 className="text-base font-semibold text-fg">
            {t(`${i18nPrefix}.title`)}
          </h3>
        </div>
        <p className="text-fg-label text-sm mb-6">
          {t(`${i18nPrefix}.description`)}
        </p>

        {/* Enable Toggle */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <label className="text-sm font-medium text-fg">
              {t(`${i18nPrefix}.enable.label`)}
            </label>
            <p className="text-fg-label text-xs mt-0.5">
              {t(`${i18nPrefix}.enable.description`)}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={localConfig.enabled}
            aria-label={t(`${i18nPrefix}.enable.label`)}
            onClick={() => updateField('enabled', !localConfig.enabled)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              localConfig.enabled ? 'bg-primary' : 'bg-field'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-panel transition-transform ${
                localConfig.enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Analyze Results Toggle */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <label className="text-sm font-medium text-fg">
              {t(`${i18nPrefix}.analyzeResults.label`)}
            </label>
            <p className="text-fg-label text-xs mt-0.5">
              {t(`${i18nPrefix}.analyzeResults.description`)}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={localConfig.analyzeResults ?? false}
            aria-label={t(`${i18nPrefix}.analyzeResults.label`)}
            onClick={() =>
              updateField('analyzeResults', !localConfig.analyzeResults)
            }
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              localConfig.analyzeResults ? 'bg-primary' : 'bg-field'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-panel transition-transform ${
                localConfig.analyzeResults ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Provider */}
        <div className="space-y-2 mb-4">
          <label className="text-sm font-medium text-fg">
            {t(`${i18nPrefix}.provider.label`)}
          </label>
          <Select
            options={PROVIDERS}
            value={localConfig.provider}
            onChange={(val) =>
              updateField('provider', val as AISearchConfig['provider'])
            }
          />
          <p className="text-fg-label text-xs">
            {t(`${i18nPrefix}.provider.description`)}
          </p>
        </div>

        {/* Model */}
        <div className="space-y-2 mb-4">
          <label className="text-sm font-medium text-fg">
            {t(`${i18nPrefix}.model.label`)}
          </label>
          <input
            type="text"
            value={localConfig.model}
            onChange={(e) => updateField('model', e.target.value)}
            placeholder="gpt-5.2"
            className="w-full px-3 py-2 bg-field border border-transparent rounded-[10px] text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus transition-colors"
          />
          <p className="text-fg-label text-xs">
            {t(`${i18nPrefix}.model.description`)}
          </p>
        </div>

        {/* API Key */}
        <div className="space-y-2 mb-4">
          <label className="text-sm font-medium text-fg">
            {t(`${i18nPrefix}.apiKey.label`)}
          </label>
          <div className="relative">
            <input
              type={showApiKey ? 'text' : 'password'}
              value={localConfig.apiKey}
              onChange={(e) => updateField('apiKey', e.target.value)}
              placeholder={t(`${i18nPrefix}.apiKey.placeholder`)}
              className="w-full px-3 py-2 pr-10 bg-field border border-transparent rounded-[10px] text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowApiKey(!showApiKey)}
              aria-label={t(
                showApiKey
                  ? 'common:buttons.hideKey'
                  : 'common:buttons.showKey',
              )}
              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-fg-hint hover:text-fg-label"
            >
              {showApiKey ? (
                <EyeOff className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <Eye className="w-4 h-4" strokeWidth={1.5} />
              )}
            </button>
          </div>
          <p className="text-fg-label text-xs">
            {t(`${i18nPrefix}.apiKey.description`)}
          </p>
        </div>

        {/* Base URL (for custom provider) */}
        {localConfig.provider === 'custom' && (
          <div className="space-y-2 mb-4">
            <label className="text-sm font-medium text-fg">
              {t(`${i18nPrefix}.baseUrl.label`)}
            </label>
            <input
              type="url"
              value={localConfig.baseUrl || ''}
              onChange={(e) => updateField('baseUrl', e.target.value)}
              placeholder={t(`${i18nPrefix}.baseUrl.placeholder`)}
              className="w-full px-3 py-2 bg-field border border-transparent rounded-[10px] text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus transition-colors"
            />
            <p className="text-fg-label text-xs">
              {t(`${i18nPrefix}.baseUrl.description`)}
            </p>
          </div>
        )}

        {/* Save Button */}
        {hasChanges && (
          <button
            type="button"
            onClick={handleSave}
            disabled={isUpdating}
            className="w-full h-9 px-3.5 text-sm font-medium bg-primary text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isUpdating ? t(`${i18nPrefix}.saving`) : t(`${i18nPrefix}.save`)}
          </button>
        )}
      </div>
    </div>
  )
}
