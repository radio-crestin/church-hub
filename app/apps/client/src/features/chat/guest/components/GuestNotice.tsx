import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

/** Why the guest page can't show the room: a link that no longer works, or a computer out of reach. */
export function GuestNotice({ kind }: { kind: 'refused' | 'unreachable' }) {
  const { t } = useTranslation('chat')
  return (
    <div
      data-testid={`chat-guest-${kind}`}
      className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center"
    >
      <h1 className="text-base font-medium text-fg">
        {t(`guest.${kind}Title`)}
      </h1>
      <p className="text-sm text-fg-label">{t(`guest.${kind}Hint`)}</p>
      {kind === 'unreachable' && (
        <Button
          variant="secondary"
          className="mt-2"
          onClick={() => window.location.reload()}
        >
          {t('guest.retry')}
        </Button>
      )}
    </div>
  )
}
