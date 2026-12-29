import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { NewCodeNote, OldCodesRow } from '~/features/direct-link'
import { RemoteAccessSwitch, useRemoteAccess } from '~/features/remote-access'
import {
  AddUserButton,
  AdministratorInviteConfirm,
  controlsEverything,
  PairingQRCode,
  type UserWithPermissions,
  useUsers,
} from '~/features/users'
import { usePermissions } from '~/provider/permissions-provider'
import { Select } from '~/ui/select'

/**
 * Settings > Phones on the computer: pick the account a phone signs in with,
 * and show the QR code it scans (camera, or "Scan the QR code" in the app).
 * The code works from anywhere, as an invite does, unless that was turned off.
 * Picking another administrator's account asks first: whoever scans its
 * code controls everything.
 */
export function ConnectPhone() {
  const { t } = useTranslation('settings')
  const { userId, needsNewCode } = usePermissions()
  const { data: users = [], isLoading } = useUsers()
  const { remoteAccess } = useRemoteAccess()
  const accounts = users.filter((user) => user.isActive)
  const [chosenId, setChosenId] = useState<number | null>(null)
  const [askingFor, setAskingFor] = useState<UserWithPermissions>()
  const account =
    accounts.find((user) => user.id === chosenId) ??
    accounts.find((user) => user.id === userId) ??
    accounts[0]

  if (needsNewCode) return <NewCodeNote />
  if (isLoading) return null

  const choose = (id: number) => {
    const picked = accounts.find((user) => user.id === id)
    const another = picked && picked.id !== account?.id && picked.id !== userId
    if (another && controlsEverything(picked)) {
      setAskingFor(picked)
    } else {
      setChosenId(id)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-fg-body">
        {remoteAccess?.enabled === false && (
          <li>{t('sections.phones.steps.wifi')}</li>
        )}
        <li>{t('sections.phones.steps.account')}</li>
        <li>{t('sections.phones.steps.scan')}</li>
      </ol>

      {account ? (
        <>
          <div>
            <label className="mb-2 block text-sm font-medium text-fg-body">
              {t('sections.phones.account')}
            </label>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <Select
                  testId="phone-account"
                  options={accounts.map((user) => ({
                    value: user.id,
                    label: user.name,
                  }))}
                  value={account.id}
                  onChange={(value) => choose(Number(value))}
                />
              </div>
              <AddUserButton
                testId="phone-add-user"
                onCreated={(user) => setChosenId(user.id)}
              />
            </div>
          </div>
          <RemoteAccessSwitch />
          <div className="max-w-md">
            <PairingQRCode
              key={account.id}
              token={account.token}
              userId={account.id}
            />
          </div>
          {askingFor && (
            <AdministratorInviteConfirm
              name={askingFor.name}
              onConfirm={() => {
                setChosenId(askingFor.id)
                setAskingFor(undefined)
              }}
              onCancel={() => setAskingFor(undefined)}
            />
          )}
        </>
      ) : (
        <p className="text-sm text-fg-label">
          {t('sections.phones.noAccounts')}{' '}
          <Link
            to="/settings/users"
            className="font-medium text-focus hover:underline"
          >
            {t('sections.phones.createAccount')}
          </Link>
        </p>
      )}
      <OldCodesRow />
    </div>
  )
}
