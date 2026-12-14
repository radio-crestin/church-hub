import type { ChatMessage } from '../types'

export interface ChatDay {
  /** The day's local midnight, ms. */
  day: number
  messages: ChatMessage[]
}

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0)

/** The messages split by the local day they were sent, in order. */
export function groupByDay(messages: ChatMessage[]): ChatDay[] {
  const days: ChatDay[] = []
  for (const message of messages) {
    const day = startOfDay(message.createdAt)
    const last = days.at(-1)
    if (last?.day === day) last.messages.push(message)
    else days.push({ day, messages: [message] })
  }
  return days
}
