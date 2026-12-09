import type { ReactNode } from 'react'

import { signInUrlOf } from '~/features/public-app/service/signInPaths'
import type { SyncStatus } from '~/features/sync'
import { usePermissions } from '~/provider/permissions-provider'
import { ChurchDevicesSection } from './ChurchDevicesSection'
import type { CloudChurchFacts } from './ChurchRows'
import { CloudDetailsSection } from './CloudDetailsSection'
import { OtherChurchesSection } from './OtherChurchesSection'
import type { AccountChurch } from '../service/accountChurch'
import type { ThisCloudDevice } from '../service/cloudDetailsApi'
import { cloudRoleOf } from '../utils/cloudRoleOf'
import { webAppRoot } from '../utils/webAppRoot'

interface CloudOverviewProps {
  title: string
  /** The church's sync here; undefined when this user may not see it. */
  status: SyncStatus | undefined
  accountEmail: string | null
  /** The churches the signed-in account opens on the web, when known. */
  accountChurches: AccountChurch[] | undefined
  /** This app's own device (the web app's). */
  device: ThisCloudDevice | undefined
  /** The browser's own device (the web app's, on the PC too): never revoked from here. */
  ownDeviceId?: string | null
  accountAction?: ReactNode
}

/** The church as the account's list or this computer's profile has it. */
function churchFacts(
  listed: AccountChurch | undefined,
  status: SyncStatus | undefined,
  webRoot: string,
): CloudChurchFacts | null {
  if (listed) {
    return {
      ...listed,
      pageUrl: listed.slug ? `${webRoot}/${listed.slug}` : null,
    }
  }
  const profile = status?.cloud?.profile
  return profile ? { ...profile } : null
}

/**
 * Settings › Church Hub Cloud's details, on the desktop and the web app
 * alike: the facts, the church's devices (for whoever manages users) and
 * the account's other churches.
 */
export function CloudOverview({
  title,
  status,
  accountEmail,
  accountChurches,
  device,
  ownDeviceId = null,
  accountAction,
}: CloudOverviewProps) {
  const { hasPermission, userName } = usePermissions()
  const webRoot = webAppRoot(status?.webAppUrl)
  const churchId = device?.churchId ?? status?.cloud?.churchId ?? null
  const listed = accountChurches?.find((church) => church.churchId === churchId)
  const others = (accountChurches ?? []).filter(
    (church) => church.access === 'member' && church.churchId !== churchId,
  )
  const role =
    churchId &&
    cloudRoleOf({
      device,
      church: listed,
      accountEmail,
      ownerEmail: status?.cloud?.ownerEmail ?? null,
      userName,
    })

  return (
    <>
      <CloudDetailsSection
        title={title}
        accountEmail={accountEmail}
        church={churchId ? churchFacts(listed, status, webRoot) : null}
        role={role || null}
        syncStatus={status?.cloud ? status : null}
        canSyncNow={Boolean(status?.cloud) && hasPermission('settings.edit')}
        manageUrl={signInUrlOf(webRoot)}
        accountAction={accountAction}
      />
      {churchId && hasPermission('users.edit') && (
        <ChurchDevicesSection
          thisDeviceId={
            ownDeviceId ?? (device && !device.isServer ? device.deviceId : null)
          }
        />
      )}
      <OtherChurchesSection churches={others} webRoot={webRoot} />
    </>
  )
}
