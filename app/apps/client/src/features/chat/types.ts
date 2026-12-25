import type { ProgramProposalCard } from '~/features/program-proposals/types'
import type { ProposalCard } from '~/features/proposals/types'

/** One message of a chat room (server: service/chat). */
export interface ChatMessage {
  id: number
  roomId: number
  /** The sender's user id; null: the church computer's own app, or a guest. */
  senderId: number | null
  /** The sender's name when sent; '' for the church computer's own app. */
  senderName: string
  /** Sent by someone without an account, through the room's secret link. */
  guest: boolean
  /** A proposal's card: the proposal's title, as it was proposed. */
  text: string
  /** Unix time, ms. */
  createdAt: number
  /** Set: the message is this proposal's card. */
  proposalId: string | null
  /** A card's proposal as last read (see mergeMessages). */
  proposal?: ProposalCard
  /** Or the proposed program change the card shows. */
  programProposal?: ProgramProposalCard
  /** With the PC off: the sender's cloud user id (null: the PC's app, a guest). */
  senderUuid?: string | null
  /** With the PC off: the device it was sent from, when the log says. */
  senderDevice?: string
  /** With the PC off: written here, waiting for the cloud log to take it. */
  pending?: boolean
}

/** A room's messages after an id, and the oldest one the room still keeps. */
export interface ChatMessagePage {
  data: ChatMessage[]
  /** Null: the room is empty. What a page holds from before it is gone. */
  oldestId: number | null
  /**
   * The state of every proposal whose card this reader may see in the room
   * (never a guest's); the server sends no other card.
   */
  proposals?: ProposalCard[]
  /** The same for the cards of proposed program changes. */
  programProposals?: ProgramProposalCard[]
}

/** A chat room: everyone who may chat sees all of them. */
export interface ChatRoom {
  id: number
  name: string
  createdAt: number
  /** Its newest message (its text cut short); null when it has none. */
  last: {
    id: number
    senderId: number | null
    senderName: string
    guest: boolean
    text: string
    createdAt: number
    /** Set: a proposal's card (`text` is its title). */
    proposalId: string | null
    /** Sent by this person from this device: neither unread nor told of here. */
    own: boolean
  } | null
  /** Messages not sent from this device and not read yet on it. */
  unread: number
}

/** A secret link to one room, for someone without an account. */
export interface ChatLink {
  id: string
  roomId: number
  createdAt: number
  /** Unix time, ms: past it the link is refused. */
  expiresAt: number
}
