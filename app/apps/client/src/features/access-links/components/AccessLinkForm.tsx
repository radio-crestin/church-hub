import { ChevronRight, Loader2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CloudTurnsOnNote, useCloudForLinks } from '~/features/cloud-devices'
import { NewCodeNote } from '~/features/direct-link'
import { LanAccessTurnsOnNote, useLanAccess } from '~/features/lan-access'
import {
  RemoteAccessTurnsOnNote,
  useRemoteAccessForLinks,
} from '~/features/remote-access'
import { useUsers } from '~/features/users'
import type { DefaultAccountKey } from '~/features/users/types'
import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button/Button'
import { Input } from '~/ui/input'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { CloudNotConnected } from './CloudNotConnected'
import { NewUserOption } from './NewUserOption'
import { UserChoice } from './UserChoice'
import type { CreateAccessLinkInput } from '../service/accessLinksApi'

const logger = createLogger('access-links')

interface AccessLinkFormProps {
  /** The default account picked until the operator picks another. */
  account?: DefaultAccountKey
  creating: boolean
  onCreate: (input: CreateAccessLinkInput) => void
}

/**
 * Who the link signs in as, a name to tell it apart, and, under the
 * advanced settings, whether it works on the church network only instead
 * of from anywhere through Church Hub Cloud.
 */
export function AccessLinkForm({
  account,
  creating,
  onCreate,
}: AccessLinkFormProps) {
  const { t } = useTranslation('settings')
  const nameId = useId()
  const { data: users = [], isLoading } = useUsers()
  const remoteAccess = useRemoteAccessForLinks()
  const lan = useLanAccess()
  const cloud = useCloudForLinks()
  const { showToast } = useToast()
  const { needsNewCode } = usePermissions()
  const accounts = users.filter((user) => user.isActive)
  const [picked, setUserId] = useState<number | null>(null)
  const userId =
    picked ??
    accounts.find((user) => account && user.defaultAccount === account)?.id ??
    null
  const [name, setName] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const [networkOnly, setNetworkOnly] = useState(false)
  const connects = !networkOnly && cloud.connectsWithLink
  const needsCloud = !networkOnly && !cloud.isConnected && !connects
  const fromAnywhere = !networkOnly && !needsCloud
  const create = async (chosen: number) => {
    if (connects) {
      try {
        await cloud.connectFirst()
      } catch (error) {
        logger.error('Church not connected for the link', error)
        showToast(
          t('sections.cloudDevices.connectFailed', {
            error: (error as Error).message,
          }),
          'error',
        )
        return
      }
    }
    if (fromAnywhere) await remoteAccess.turnOnIfOff()
    // The OS asks about the local network now, before the link is shown.
    if (networkOnly && lan.lanAccess?.on === false) {
      await lan
        .turnOn()
        .catch((error) =>
          logger.error('LAN access not turned on for the link', error),
        )
    }
    onCreate({ userId: chosen, name: name.trim(), networkOnly })
  }
  const useNetworkOnly = () => {
    setAdvanced(true)
    setNetworkOnly(true)
  }

  if (isLoading || cloud.isLoading) return null

  if (needsNewCode) return <NewCodeNote />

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
        {connects && <CloudTurnsOnNote />}
        {fromAnywhere && remoteAccess.isOff && <RemoteAccessTurnsOnNote />}
        {networkOnly && lan.lanAccess?.on === false && <LanAccessTurnsOnNote />}
      </div>
      {needsCloud ? (
        <CloudNotConnected
          canConnect={cloud.canConnect}
          onNetworkOnly={useNetworkOnly}
        />
      ) : (
        <Button
          onClick={() => userId !== null && void create(userId)}
          disabled={
            creating ||
            cloud.isConnecting ||
            remoteAccess.isTurningOn ||
            lan.isTurningOn ||
            userId === null
          }
          data-testid="access-link-create"
          className="w-full"
        >
          {(creating || cloud.isConnecting) && (
            <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
          )}
          {t('sections.sharing.access.create')}
        </Button>
      )}
    </div>
  )
}
