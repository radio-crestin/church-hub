import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface AiMixingFoundProps {
  /** "4 AI Mixing recordings on this computer". */
  label: string
  onChoose: () => void
  testId: string
}

/** AI Mixing's recordings, found while looking for something to import: opens their list. */
export function AiMixingFound({ label, onChoose, testId }: AiMixingFoundProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-field px-3 py-2">
      <span className="min-w-0 flex-1 text-sm text-fg-body">{label}</span>
      <Button
        size="sm"
        variant="secondary"
        data-testid={testId}
        onClick={onChoose}
        className="bg-panel max-md:h-11"
      >
        {t('recordings.aiMixing.choose')}
      </Button>
    </div>
  )
}
