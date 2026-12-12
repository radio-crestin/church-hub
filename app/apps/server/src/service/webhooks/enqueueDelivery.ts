import { createLogger } from '../../utils/logger'

const logger = createLogger('webhooks')

/**
 * The most deliveries one webhook keeps waiting: a receiver that is down
 * for a whole service loses its oldest events, not the PC's memory.
 */
const MAX_WAITING = 100

interface DeliveryQueue {
  jobs: Array<() => Promise<unknown>>
  running: boolean
}

const queues = new Map<string, DeliveryQueue>()

async function drain(webhookId: string, queue: DeliveryQueue): Promise<void> {
  queue.running = true
  for (let job = queue.jobs.shift(); job; job = queue.jobs.shift()) {
    // One failed delivery must not stop the ones after it.
    try {
      await job()
    } catch (error) {
      logger.error(`Webhook ${webhookId} delivery failed: ${error}`)
    }
  }
  queue.running = false
  queues.delete(webhookId)
}

/**
 * Runs `job` after the webhook's earlier deliveries: each webhook has its
 * own queue, so its events arrive in order and a slow URL never delays
 * another webhook. Returns at once.
 */
export function enqueueDelivery(
  webhookId: string,
  job: () => Promise<unknown>,
): void {
  const queue = queues.get(webhookId) ?? { jobs: [], running: false }
  queues.set(webhookId, queue)
  if (queue.jobs.length >= MAX_WAITING) {
    queue.jobs.shift()
    logger.warning(
      `Webhook ${webhookId} has ${MAX_WAITING} deliveries waiting: dropped the oldest`,
    )
  }
  queue.jobs.push(job)
  if (!queue.running) void drain(webhookId, queue)
}
