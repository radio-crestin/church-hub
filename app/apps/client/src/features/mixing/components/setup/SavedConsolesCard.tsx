import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { ConfirmModal } from '~/ui/modal'
import { SavedConsoleRow } from './SavedConsoleRow'
import { useSavedConsoleActions } from '../../hooks/useSavedConsoleActions'
import { useSavedConsoles } from '../../hooks/useSavedConsoles'
import type { SavedConsole } from '../../types'

interface SavedConsolesCardProps {
  canSetup: boolean
}

/** Settings › Consoles: every console this computer knows, each with its backups; one is connected at a time. */
export function SavedConsolesCard({ canSetup }: SavedConsolesCardProps) {
  const { t } = useTranslation('mixing')
  const { data } = useSavedConsoles()
  const actions = useSavedConsoleActions()
  const [forgetting, setForgetting] = useState<SavedConsole | null>(null)
  const consoles = data?.consoles ?? []

  return (
    <SettingsSection
      testId="mixing-saved-consoles"
      title={t('setup.consoles.title')}
      description={t('setup.consoles.description')}
    >
      {consoles.length === 0 ? (
        <p className="text-sm text-fg-hint">{t('setup.consoles.none')}</p>
      ) : (
        <ul className="flex flex-col">
          {consoles.map((saved) => (
            <SavedConsoleRow
              key={saved.id}
              saved={saved}
              state={saved.active ? (data?.status.state ?? null) : null}
              canSetup={canSetup}
              isBusy={
                actions.connect.isPending ||
                actions.rename.isPending ||
                actions.forget.isPending
              }
              onConnect={() => actions.connect.mutate(saved.id)}
              onRename={(name) =>
                actions.rename.mutate({ console: saved, name })
              }
              onForget={() => setForgetting(saved)}
            />
          ))}
        </ul>
      )}
      <ConfirmModal
        isOpen={forgetting !== null}
        title={t('setup.consoles.forgetTitle', {
          name: forgetting?.name ?? '',
        })}
        message={
          forgetting?.active
            ? t('setup.consoles.forgetActive')
            : t('setup.consoles.forgetMessage')
        }
        confirmLabel={t('setup.consoles.forget')}
        variant="danger"
        isLoading={actions.forget.isPending}
        onConfirm={() => {
          if (forgetting) actions.forget.mutate(forgetting.id)
          setForgetting(null)
        }}
        onCancel={() => setForgetting(null)}
        testId="mixing-forget-console"
      />
    </SettingsSection>
  )
}
