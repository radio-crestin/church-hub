/** A message of the church's cloud chat log, decrypted on this device. */
export interface CloudChatEntry {
  seq: number
  room: number
  roomName: string
  text: string
  name: string
  /** Unix ms, never later than the log stored it. */
  sentAt: number
  /** Who sent it, as the backend knows them (or the PC names); null: the PC's own app, or a guest. */
  senderUuid: string | null
  /** The device it was sent from, when its sender's app says. */
  device?: string
  guest: boolean
  /** Written by the PC (the log names no user): only its room names are taken. */
  byPc: boolean
}

/** Someone who may chat, as the PC lists them (GET /api/chat/members). */
export interface CloudChatMember {
  /** Their cloud user id: the one the log names their devices' messages by. */
  uuid: string
  name: string
}

/** A message written with the PC off, kept on this device until the log takes it. */
export interface CloudChatOutboxItem {
  messageId: string
  room: number
  roomName: string
  text: string
  name: string
  sentAt: number
  /** This device (none on one kept from an older version). */
  device?: string
}

/** What this device knows of the church's cloud chat. */
export type CloudChatStatus =
  /** Not this device's way to chat: the PC serves it, or it has no binding or keys. */
  | 'none'
  | 'checking'
  | 'on'
  /** A super admin hasn't turned it on: chat needs the PC. */
  | 'off'

/** Where this device reaches the cloud log, as its binding to the church says. */
export interface CloudChatTarget {
  serviceUrl: string
  churchId: string
  token: string
  userUuid: string | null
  userName: string
}
