import { useEffect, useState } from 'react'

import { followKeyboard } from '~/ui/layout/follow-keyboard'
import { lockPageScroll } from '~/ui/layout/lock-page-scroll'
import { GuestConversation } from './GuestConversation'
import { GuestNameForm } from './GuestNameForm'
import { GuestNotice } from './GuestNotice'
import {
  fetchGuestRoom,
  type GuestChatServer,
  GuestLinkRefused,
} from '../service/guestChatApi'
import { readGuestName, writeGuestName } from '../service/guestName'

type RoomState =
  | { kind: 'loading' }
  | { kind: 'open'; name: string }
  | { kind: 'refused' }
  | { kind: 'unreachable' }

/**
 * A chat room's guest page: someone without an account, signed in with the
 * room's secret link alone, chooses a name, then reads and writes there.
 */
export function GuestChatPage({ server }: { server: GuestChatServer }) {
  const [room, setRoom] = useState<RoomState>({ kind: 'loading' })
  const [name, setName] = useState(readGuestName)
  const [askName, setAskName] = useState(() => !readGuestName())

  // Like the app's window, the page ends above a phone's keyboard, and only
  // the messages scroll.
  useEffect(followKeyboard, [])
  useEffect(lockPageScroll, [])

  useEffect(() => {
    fetchGuestRoom(server).then(
      ({ room: found }) => setRoom({ kind: 'open', name: found.name }),
      (error) =>
        setRoom({
          kind: error instanceof GuestLinkRefused ? 'refused' : 'unreachable',
        }),
    )
  }, [server])

  const join = (chosen: string) => {
    writeGuestName(chosen)
    setName(chosen)
    setAskName(false)
  }

  return (
    <main
      data-testid="chat-guest-page"
      // The loading page stays over it until the room is known.
      data-app-pending={room.kind === 'loading' || undefined}
      className="app-shell safe-area-top safe-area-bottom flex flex-col bg-app text-fg"
    >
      {room.kind === 'loading' ? null : room.kind !== 'open' ? (
        <GuestNotice kind={room.kind} />
      ) : askName ? (
        <GuestNameForm roomName={room.name} initial={name} onJoin={join} />
      ) : (
        <GuestConversation
          server={server}
          roomName={room.name}
          name={name}
          onChangeName={() => setAskName(true)}
        />
      )}
    </main>
  )
}
