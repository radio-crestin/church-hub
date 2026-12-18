import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isTauri } from '~/config'
import { Button } from '~/ui/button'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useChatNotifySettings } from '../hooks/useChatNotifySettings'
import {
  askSystemNotifications,
  readSystemNotificationState,
  type SystemNotificationState,
  systemNotificationState,
} from '../service/systemNotifications'

/**
 * This device's message notifications: on or off, the sound, and the
 * browser's own permission, asked only when the user turns them on here.
 */
export function ChatNotifyModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('chat')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { settings, change } = useChatNotifySettings()
  const [system, setSystem] = useState(systemNotificationState)

  useEffect(() => dialogRef.current?.showModal(), [])
  // The desktop app's answer may have changed in the system's settings.
  useEffect(() => {
    void readSystemNotificationState().then(setSystem)
  }, [])

  const ask = async () => setSystem(await askSystemNotifications())
  const turn = (enabled: boolean) => {
    change({ enabled })
    if (enabled && system === 'default') void ask()
  }

  return (
    <dialog
      ref={dialogRef}
      data-testid="chat-notify-modal"
      aria-labelledby="chat-notify-title"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-line bg-panel p-0 shadow-popover backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="flex flex-col gap-3 p-5">
        <h2 id="chat-notify-title" className="text-base font-semibold text-fg">
          {t('notify.settingsTitle')}
        </h2>
        <SwitchRow
          label={t('notify.enabled')}
          description={t('notify.enabledHint')}
          checked={settings.enabled}
          onCheckedChange={turn}
          testId="chat-notify-enabled"
        />
        <SwitchRow
          label={t('notify.sound')}
          description={t('notify.soundHint')}
          checked={settings.sound}
          onCheckedChange={(sound) => change({ sound })}
          disabled={!settings.enabled || system !== 'granted'}
          testId="chat-notify-sound"
        />
        {settings.enabled && (
          <SystemState state={system} onAsk={() => void ask()} />
        )}
        <div className="flex justify-end border-t border-line pt-3">
          <Button onClick={onClose} data-testid="chat-notify-done">
            {t('common:buttons.done')}
          </Button>
        </div>
      </div>
    </dialog>
  )
}

/** Whether the system shows them too, and the way to allow it. */
function SystemState({
  state,
  onAsk,
}: {
  state: SystemNotificationState
  onAsk: () => void
}) {
  const { t } = useTranslation('chat')
  if (state === 'granted') return null
  if (state === 'default') {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-fg-label">{t('notify.systemAsk')}</p>
        <Button
          variant="secondary"
          size="sm"
          onClick={onAsk}
          data-testid="chat-notify-allow"
        >
          {t('notify.systemAllow')}
        </Button>
      </div>
    )
  }
  return (
    <p className="text-sm text-fg-label" data-testid="chat-notify-system-off">
      {t(
        state === 'denied'
          ? isTauri()
            ? 'notify.systemDeniedApp'
            : 'notify.systemDenied'
          : 'notify.systemUnsupported',
      )}
    </p>
  )
}
