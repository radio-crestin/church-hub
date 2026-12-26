import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePairingChatKeys } from '~/features/chat-keys'
import { LanLinkGate } from '~/features/lan-access'
import { isTunnelAddress } from '~/service/api-url'
import { Select, type SelectOption } from '~/ui/select'
import { createLogger } from '~/utils/logger'
import { LinkQRCode } from './LinkQRCode'
import {
  getExternalInterfaces,
  getUserAuthUrl,
  getUserAuthUrlForIp,
  type NetworkInterface,
} from '../service'

const logger = createLogger('pairing')

interface PairingQRCodeProps {
  token: string
  /** The user `token` signs in: the code carries the chat keys if they may chat. */
  userId: number
  /** Appended to the link for the phone app (remote access: #remote=…). */
  fragment?: string
}

/**
 * The QR code another device scans to sign in as the user with `token`: the
 * computer's address on the chosen network, and the same link to copy. Its
 * fragment, which never reaches a server, carries the church's chat keys
 * when that user may chat.
 */
export function PairingQRCode({
  token,
  userId,
  fragment = '',
}: PairingQRCodeProps) {
  const { t } = useTranslation('settings')
  const [interfaces, setInterfaces] = useState<NetworkInterface[]>([])
  const [selected, setSelected] = useState<NetworkInterface | null>(null)
  const chatKeys = usePairingChatKeys(userId)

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

  const options: SelectOption<number | string>[] = useMemo(
    () =>
      interfaces.map((iface) => ({
        value: iface.address,
        label: `${iface.name} - ${iface.address}`,
      })),
    [interfaces],
  )

  const params = new URLSearchParams(fragment.replace(/^#/, ''))
  if (chatKeys) params.set(CHAT_KEY_PARAM, chatKeys)
  const link = selected
    ? getUserAuthUrlForIp(token, selected.address)
    : getUserAuthUrl(token)
  const authUrl = link + (params.size > 0 ? `#${params}` : '')

  return (
    <LanLinkGate anywhere={params.has('remote')}>
      <div className="flex flex-col gap-4">
        {interfaces.length > 0 && (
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

        {/* Through the tunnel, the computer's own address comes in a moment. */}
        {!isTunnelAddress(link) && <LinkQRCode url={authUrl} />}
      </div>
    </LanLinkGate>
  )
}
