import { ChevronRight, Loader2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { RemoteAccessSwitch, useRemoteAccess } from '~/features/remote-access'
import { useUsers } from '~/features/users'
import { Button } from '~/ui/button/Button'
import { Input } from '~/ui/input'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { CloudNotConnected } from './CloudNotConnected'
import { NewUserOption } from './NewUserOption'
import { UserChoice } from './UserChoice'
import { useCloudConnected } from '../hooks/useCloudConnected'
import type { CreateAccessLinkInput } from '../service/accessLinksApi'

interface AccessLinkFormProps {
  creating: boolean
  onCreate: (input: CreateAccessLinkInput) => void
}

/**
 * Who the link signs in as, a name to tell it apart, and, under the
 * advanced settings, whether it works on the church network only instead
 * of from anywhere through Church Hub Cloud.
 */
export function AccessLinkForm({ creating, onCreate }: AccessLinkFormProps) {
  const { t } = useTranslation('settings')
  const nameId = useId()
  const { data: users = [], isLoading } = useUsers()
  const { remoteAccess } = useRemoteAccess()
  const cloud = useCloudConnected()
  const accounts = users.filter((user) => user.isActive)
  const [userId, setUserId] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const [networkOnly, setNetworkOnly] = useState(false)
  const needsCloud = !networkOnly && cloud.connected === false
  const useNetworkOnly = () => {
    setAdvanced(true)
    setNetworkOnly(true)
  }

  if (isLoading || cloud.connected === undefined) return null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <UserChoice users={accounts} userId={userId} onChange={setUserId} />
        <NewUserOption onCreated={(user) => setUserId(user.id)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={nameId} className="text-xs text-fg-label">
          {t('sections.sharing.access.name')}
        </label>
        <Input
          id={nameId}
          value={name}
          maxLength={200}
          placeholder={t('sections.sharing.access.namePlaceholder')}
          onChange={(event) => setName(event.target.value)}
          data-testid="access-link-name"
        />
      </div>
      <div className="flex flex-col gap-3 border-t border-line pt-3">
        <button
          type="button"
          aria-expanded={advanced}
          onClick={() => setAdvanced(!advanced)}
          data-testid="access-link-advanced"
          className="-mx-1 flex h-8 touch:h-11 items-center gap-1.5 self-start rounded-lg px-1 text-sm text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
        >
          <ChevronRight
            size={14}
            strokeWidth={1.75}
            className={advanced ? 'rotate-90' : ''}
          />
          {t('sections.sharing.access.advanced')}
        </button>
        {advanced && (
          <SwitchRow
            label={t('sections.sharing.access.networkOnly')}
            description={t('sections.sharing.access.networkOnlyHint')}
            checked={networkOnly}
            onCheckedChange={setNetworkOnly}
            testId="access-link-network-only"
          />
        )}
        {!networkOnly && cloud.connected && remoteAccess?.enabled === false && (
          <RemoteAccessSwitch />
        )}
      </div>
      {needsCloud ? (
        <CloudNotConnected onNetworkOnly={useNetworkOnly} />
      ) : (
        <Button
          onClick={() =>
            userId !== null &&
            onCreate({ userId, name: name.trim(), networkOnly })
          }
          disabled={creating || userId === null}
          data-testid="access-link-create"
          className="w-full"
        >
          {creating && (
            <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
          )}
          {t('sections.sharing.access.create')}
        </Button>
      )}
    </div>
  )
}
