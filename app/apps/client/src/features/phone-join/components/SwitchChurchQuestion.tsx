import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'

/**
 * Asked before an invite takes a phone already connected to a church
 * computer over to the invite's church.
 */
export function SwitchChurchQuestion({
  churchName,
  onConnect,
  onCancel,
}: {
  churchName?: string
  onConnect: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('publicApp')
  return (
    <div
      data-testid="switch-church-question"
      className="mx-auto flex max-w-sm flex-col items-center gap-3 py-16 text-center"
    >
      <h2 className="text-base font-semibold text-fg">
        {churchName
          ? t('appJoin.switch.title', { church: churchName })
          : t('appJoin.switch.titleUnnamed')}
      </h2>
      <p className="text-sm text-fg-label">{t('appJoin.switch.body')}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button size="lg" variant="secondary" onClick={onCancel}>
          {t('appJoin.switch.cancel')}
        </Button>
        <Button size="lg" onClick={onConnect}>
          {t('appJoin.switch.confirm')}
        </Button>
      </div>
    </div>
  )
}
