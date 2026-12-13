import { AppWindow, Share } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { createLogger } from '~/utils/logger'
import { ChoiceSection } from './ChoiceSection'
import { promptInstall } from '../service/promptInstall'
import type { WebInstallWay } from '../utils/webInstallWay'

const logger = createLogger('app-install')

interface WebAppChoiceProps {
  way: WebInstallWay
  /** The dialog's only choice (a phone): its button is the primary action. */
  only: boolean
  /** Before the browser's prompt shows: the dialog steps aside for it. */
  onPrompt: () => void
}

/** The web app's install: the browser's prompt, else the steps its browser takes. */
function InstallAction({ way, only, onPrompt }: WebAppChoiceProps) {
  const { t } = useTranslation('sidebar')
  if (way === 'prompt') {
    const install = () => {
      onPrompt()
      promptInstall().catch((error) =>
        logger.warn('The install prompt failed', error),
      )
    }
    return (
      <Button
        variant={only ? 'primary' : 'secondary'}
        size="lg"
        className="w-full md:h-9"
        onClick={install}
        data-testid="install-web-prompt"
      >
        {t('installApp.web.install')}
      </Button>
    )
  }
  return (
    <p
      className="flex items-start gap-2 text-sm text-fg"
      data-testid="install-web-steps"
    >
      {way === 'homeScreen' && (
        <Share
          size={16}
          strokeWidth={1.5}
          className="mt-0.5 shrink-0 text-fg-label"
          aria-hidden
        />
      )}
      <span>{t(`installApp.web.${way}`)}</span>
    </p>
  )
}

/** The web app, second: on this device's home screen or dock, nothing to download. */
export function WebAppChoice(props: WebAppChoiceProps) {
  const { t } = useTranslation('sidebar')
  return (
    <ChoiceSection
      testId="install-choice-web"
      icon={AppWindow}
      title={t('installApp.web.title')}
      body={t('installApp.web.body')}
    >
      <InstallAction {...props} />
    </ChoiceSection>
  )
}
