export const WEBHOOKS_KEY = ['webhooks'] as const

export const deliveriesKey = (id: string) =>
  [...WEBHOOKS_KEY, id, 'deliveries'] as const
