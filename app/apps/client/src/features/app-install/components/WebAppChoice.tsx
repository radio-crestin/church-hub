import { AppWindow, Share } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { createLogger } from '~/utils/logger'
import { ChoiceCard } from './ChoiceCard'
import { promptInstall } from '../service/promptInstall'
import type { WebInstallWay } from '../utils/webInstallWay'

const logger = createLogger('app-install')

/** The web app's install: the browser's prompt, else the steps its browser takes. */
function InstallAction({ way }: { way: WebInstallWay }) {
  const { t } = useTranslation('sidebar')
  if (way === 'prompt') {
    return (
      <Button
        variant="secondary"
        size="lg"
        className="w-full md:h-9"
        onClick={() =>
          promptInstall().catch((error) =>
            logger.warn('The install prompt failed', error),
          )
        }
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
export function WebAppChoice({ way }: { way: WebInstallWay }) {
  const { t } = useTranslation('sidebar')
  return (
    <ChoiceCard
      testId="install-choice-web"
      icon={AppWindow}
      title={t('installApp.web.title')}
      body={t('installApp.web.body')}
    >
      <InstallAction way={way} />
    </ChoiceCard>
  )
}
