import { Link2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { ChatLinkList } from './ChatLinkList'
import { ChatLinkShown } from './ChatLinkShown'
import { useChatLinks } from '../hooks/useChatLinks'
import type { ChatRoom } from '../types'
import { type GuestLinkUrl, guestLinkUrls } from '../utils/guestLinkUrls'

const logger = createLogger('chat')

interface ChatLinkModalProps {
  room: ChatRoom
  onClose: () => void
}

/**
 * Shares a room with someone without an account: a secret link (shown once)
 * to read and write in this room only, for 30 days; and the links that
 * stand, each revocable.
 */
export function ChatLinkModal({ room, onClose }: ChatLinkModalProps) {
  const { t } = useTranslation('chat')
  const { showToast } = useToast()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { links, create, revoke } = useChatLinks(room.id)
  const [made, setMade] = useState<GuestLinkUrl[] | null>(null)

  useEffect(() => dialogRef.current?.showModal(), [])

  const makeLink = async () => {
    try {
      setMade(guestLinkUrls(await create.mutateAsync()))
    } catch (error) {
      logger.error('Guest link not made', error)
      showToast(t('link.error'), 'error')
    }
  }

  const revokeLink = async (linkId: string) => {
    try {
      await revoke.mutateAsync(linkId)
      showToast(t('link.revoked'), 'success')
    } catch (error) {
      logger.error('Guest link not revoked', error)
      showToast(t('link.revokeError'), 'error')
    }
  }

  return (
    <dialog
      ref={dialogRef}
      data-testid="chat-link-modal"
      aria-labelledby="chat-link-title"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-line bg-panel p-0 shadow-popover backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="flex flex-col gap-4 p-5">
        <div>
          <h2 id="chat-link-title" className="text-base font-semibold text-fg">
            {t('link.title', { name: room.name })}
          </h2>
          <p className="mt-1 text-sm text-fg-label">{t('link.description')}</p>
        </div>

        {made ? (
          <ChatLinkShown urls={made} />
        ) : (
          <Button
            onClick={makeLink}
            disabled={create.isPending}
            data-testid="chat-link-create"
            className="self-start"
          >
            <Link2 size={16} strokeWidth={1.5} />
            {t(create.isPending ? 'link.making' : 'link.create')}
          </Button>
        )}

        <ChatLinkList
          links={links.data ?? []}
          isRevoking={revoke.isPending}
          onRevoke={revokeLink}
        />

        <div className="flex justify-end border-t border-line pt-3">
          <Button onClick={onClose} data-testid="chat-link-done">
            {t('common:buttons.done')}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
