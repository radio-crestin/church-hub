import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { AccountChooser } from './AccountChooser'
import { usePhoneAccounts } from '../hooks/usePhoneAccounts'
import { leavePhoneAccount } from '../service/leavePhoneAccount'
import { accountLabels } from '../utils/accountLabels'

interface ConnectingActionsProps {
  /** False once the phone stopped trying to connect. */
  connecting?: boolean
}

/**
 * The ways out of a phone's connecting screen, shown from its first
 * moment: Cancel (back to the start screen, every retry stopped) and
 * Change account, which opens the chooser (open already when the phone
 * remembers more than one). Once it stopped trying, the account can be
 * opened again from the chooser.
 */
export function ConnectingActions({
  connecting = true,
}: ConnectingActionsProps) {
  const { t } = useTranslation('settings')
  const chooser = usePhoneAccounts()
  const [choosing, setChoosing] = useState(chooser.accounts.length > 1)
  const current = chooser.accounts.find((a) => a.id === chooser.currentId)
  const label =
    current &&
    accountLabels(current, t('sections.apiUrl.accounts.unnamedChurch'))

  return (
    <div data-testid="connecting-actions" className="flex flex-col gap-3">
      {!choosing && label && (
        <p
          className="truncate text-center text-xs text-fg-hint"
          data-testid="connecting-account"
        >
          {[label.title, label.place].filter(Boolean).join(' · ')}
        </p>
      )}
      {choosing && (
        <div className="max-h-[50dvh] overflow-y-auto">
          <AccountChooser
            {...chooser}
            currentId={connecting ? chooser.currentId : null}
          />
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={choosing}
          className="aria-expanded:bg-selected"
          onClick={() => setChoosing(!choosing)}
          data-testid="connecting-change-account"
        >
          {t('sections.apiUrl.accounts.change')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => leavePhoneAccount()}
          data-testid="connecting-cancel"
        >
          {t('sections.apiUrl.accounts.cancel')}
        </Button>
      </div>
    </div>
  )
}
