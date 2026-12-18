import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  RemoteAccessTurnsOnNote,
  useRemoteAccessForLinks,
} from '~/features/remote-access'
import {
  AddUserButton,
  AdministratorInviteConfirm,
  controlsEverything,
  LinkQRCode,
  useUsers,
} from '~/features/users'
import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { Select } from '~/ui/select'
import { useToast } from '~/ui/toast'
import type { useCloudDevices } from '../hooks/useCloudDevices'

interface AddCloudDeviceProps {
  add: ReturnType<typeof useCloudDevices>['add']
}

/**
 * "Add a device": the account it writes as and a name to tell it apart, then
 * the join link and its QR code (shown once: the token is in it). A link for
 * an administrator's account asks first: whoever opens it controls everything.
 */
export function AddCloudDevice({ add }: AddCloudDeviceProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { data: users = [] } = useUsers()
  const remoteAccess = useRemoteAccessForLinks()
  const accounts = users.filter((user) => user.isActive)
  const [userId, setUserId] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [asking, setAsking] = useState(false)
  const account = accounts.find((user) => user.id === userId) ?? accounts[0]

  const create = async () => {
    if (!account) return
    await remoteAccess.turnOnIfOff()
    add.mutate(
      { userId: account.id, name: name.trim() || account.name },
      {
        onError: (error) =>
          showToast(
            t('sections.cloudDevices.createFailed', { error: error.message }),
            'error',
          ),
      },
    )
  }

  const askOrCreate = () => {
    if (account && controlsEverything(account)) setAsking(true)
    else void create()
  }

  if (add.data) {
    return (
      <div className="flex max-w-md flex-col gap-3">
        <p className="text-sm text-fg-body">
          {t('sections.cloudDevices.linkHint')}
        </p>
        <LinkQRCode url={add.data.joinUrl} testId="join-qr" />
        <Button variant="secondary" onClick={() => add.reset()}>
          {t('sections.cloudDevices.another')}
        </Button>
      </div>
    )
  }

  return (
    <div className="flex max-w-md flex-col gap-3">
      <div>
        <label className="mb-2 block text-sm font-medium text-fg-body">
          {t('sections.cloudDevices.account')}
        </label>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <Select
              testId="cloud-device-account"
              options={accounts.map((user) => ({
                value: user.id,
                label: user.name,
              }))}
              value={account?.id ?? null}
              onChange={(value) => setUserId(Number(value))}
            />
          </div>
          <AddUserButton
            testId="cloud-device-add-user"
            onCreated={(user) => setUserId(user.id)}
          />
        </div>
      </div>
      <div>
        <label
          htmlFor="cloud-device-name"
          className="mb-2 block text-sm font-medium text-fg-body"
        >
          {t('sections.cloudDevices.name')}
        </label>
        <Input
          id="cloud-device-name"
          value={name}
          maxLength={200}
          placeholder={t('sections.cloudDevices.namePlaceholder')}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      {remoteAccess.isOff && <RemoteAccessTurnsOnNote />}
      <Button
        onClick={askOrCreate}
        disabled={!account || add.isPending || remoteAccess.isTurningOn}
        data-testid="cloud-device-create"
      >
        {add.isPending
          ? t('sections.cloudDevices.creating')
          : t('sections.cloudDevices.create')}
      </Button>
      {asking && account && (
        <AdministratorInviteConfirm
          name={account.name}
          onConfirm={() => {
            setAsking(false)
            void create()
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </div>
  )
}
