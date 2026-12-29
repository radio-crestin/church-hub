/**
 * What a phone and this computer say over the tunnel's data channel
 * (mirrored in the client's features/remote-access/tunnel/tunnelProtocol.ts).
 * Phone → computer: an HTTP request, or opening, writing to and closing a
 * WebSocket on the server. Computer → phone: the response, and the socket's
 * events. Bodies travel as base64.
 *
 * A phone that asks to (`stream`) gets a large response in parts: its head,
 * its data as it is read, its end; it can cancel it midway. A computer from
 * before that answers whole (`http`), and a phone from before never asks.
 */
export type PhoneMessage =
  | {
      type: 'http'
      id: number
      method: string
      path: string
      headers: Array<[string, string]>
      body?: string
      stream?: true
      /** The body comes after it in parts (`http-body`), then `http-body-end`. */
      bodyFollows?: true
    }
  | { type: 'http-body'; id: number; data: string }
  | { type: 'http-body-end'; id: number }
  | { type: 'http-cancel'; id: number }
  | { type: 'ws-open'; id: number; path: string }
  | { type: 'ws-send'; id: number; data: string }
  | { type: 'ws-close'; id: number }

export type ComputerMessage =
  /** Said once, before its first answer: what it takes that older ones don't. */
  | { type: 'hello'; takesBodyParts: true }
  | {
      type: 'http'
      id: number
      status: number
      headers: Array<[string, string]>
      body: string
    }
  | {
      type: 'http-head'
      id: number
      status: number
      headers: Array<[string, string]>
    }
  | { type: 'http-data'; id: number; data: string }
  /** The body is over; `failed`: it broke off before its end. */
  | { type: 'http-end'; id: number; failed?: true }
  | { type: 'ws-open'; id: number }
  /** A binary frame (a terminal's output) travels as base64, marked `binary`. */
  | { type: 'ws-message'; id: number; data: string; binary?: true }
  | { type: 'ws-close'; id: number }
