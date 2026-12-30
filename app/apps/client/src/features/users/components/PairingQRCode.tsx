import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useBackendStatus } from '~/features/backend-status/hooks/useBackendStatus'
import { usePairingChatKeys } from '~/features/chat-keys'
import { useDirectCode } from '~/features/direct-link/hooks/useDirectCode'
import { buildPairingUrl } from '~/features/direct-link/service/pairingUrl'
import { LanLinkGate } from '~/features/lan-access'
import { useRemoteAccessByDefault } from '~/features/remote-access'
import { Select, type SelectOption } from '~/ui/select'
import { createLogger } from '~/utils/logger'
import { LinkQRCode } from './LinkQRCode'
import {
  getDirectCodeUrl,
  getExternalInterfaces,
  type NetworkInterface,
} from '../service'

const logger = createLogger('pairing')

interface PairingQRCodeProps {
  token: string
  /** The user `token` signs in: the code carries the chat keys if they may chat. */
  userId: number
}

/** This computer's networks, and the one the church's phones are on. */
function useNetworks() {
  const [interfaces, setInterfaces] = useState<NetworkInterface[]>([])
  const [selected, setSelected] = useState<NetworkInterface | null>(null)
  useEffect(() => {
    getExternalInterfaces()
      .then((found) => {
        setInterfaces(found)
        setSelected((current) => current ?? found[0] ?? null)
      })
      .catch((error) => {
        logger.error('network interfaces unavailable', error)
        setInterfaces([])
      })
  }, [])
  return { interfaces, selected, setSelected }
}

/**
 * The church network's own code. Made only once shown, inside LanLinkGate:
 * making one lets the network in, which the person agrees to first.
 */
function NetworkCode({ userId, address }: { userId: number; address: string }) {
  const code = useDirectCode(userId)
  return code && <LinkQRCode url={getDirectCodeUrl(code, address)} />
}

/**
 * The code another device scans to sign in as the user with `token`, and the
 * same link to copy. The usual one opens the hub's page, encrypted, which
 * reaches this computer on the church Wi-Fi or from anywhere. With no
 * internet here, or access from anywhere off, the church network's own: it
 * opens this computer's address, lasts minutes and never opens a terminal.
 */
export function PairingQRCode({ token, userId }: PairingQRCodeProps) {
  const { t } = useTranslation('settings')
  const { remoteAccess } = useRemoteAccessByDefault()
  const { data: backend } = useBackendStatus()
  const { interfaces, selected, setSelected } = useNetworks()
  const chatKeys = usePairingChatKeys(userId)
  const [wantsNetworkCode, setWantsNetworkCode] = useState(false)

  const isOffline = Boolean(backend?.relay.unreachableSince)
  const reason = !remoteAccess?.enabled ? 'off' : isOffline ? 'offline' : null
  const isNetworkCode = wantsNetworkCode || reason !== null

  const options: SelectOption<number | string>[] = useMemo(
    () =>
      interfaces.map((iface) => ({
        value: iface.address,
        label: `${iface.name} - ${iface.address}`,
      })),
    [interfaces],
  )

  if (!remoteAccess) return null
  const { publicAppUrl, relay, secret, link } = remoteAccess
  const anywhereUrl =
    link &&
    buildPairingUrl(
      publicAppUrl,
      { token, link, relay: { relay, room: secret } },
      chatKeys ? { [CHAT_KEY_PARAM]: chatKeys } : {},
    )

  return (
    <LanLinkGate anywhere={!isNetworkCode}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-fg-label" data-testid="pairing-code-kind">
          {reason && `${t(`sections.phones.code.${reason}`)} `}
          {t(`sections.phones.code.${isNetworkCode ? 'network' : 'anywhere'}`)}
        </p>
        {isNetworkCode && interfaces.length > 1 && (
          <div>
            <label className="mb-2 block text-sm font-medium text-fg-body">
              {t('sections.users.modals.qrCode.networkInterface')}
            </label>
            <Select
              options={options}
              value={selected?.address ?? null}
              onChange={(value) =>
                setSelected(interfaces.find((i) => i.address === value) ?? null)
              }
            />
          </div>
        )}
        {!isNetworkCode && anywhereUrl && <LinkQRCode url={anywhereUrl} />}
        {isNetworkCode && selected && (
          <NetworkCode userId={userId} address={selected.address} />
        )}
        {reason === null && (
          <button
            type="button"
            onClick={() => setWantsNetworkCode(!wantsNetworkCode)}
            data-testid="pairing-code-switch"
            className="self-start rounded text-sm font-medium text-focus hover:underline focus:outline-none focus-visible:ring-1 focus-visible:ring-focus touch:min-h-11"
          >
            {t(
              `sections.phones.code.${isNetworkCode ? 'useAnywhere' : 'useNetwork'}`,
            )}
          </button>
        )}
      </div>
    </LanLinkGate>
  )
}
