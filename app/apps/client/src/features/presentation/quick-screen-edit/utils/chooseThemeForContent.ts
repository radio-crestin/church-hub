import { getBibleTopics } from '~/features/bible/topics/service/getBibleTopics'
import { setPassageTemplate } from '~/features/bible/topics/service/setPassageTemplate'
import { setTopicTemplate } from '~/features/bible/topics/service/setTopicTemplate'
import {
  getScheduleById,
  setScheduleItemTemplate,
} from '~/features/schedules/service'
import { buildScheduleFlatItems } from '~/features/schedules/utils/scheduleFlatItems'
import type { ThemeHolder } from './themeHolderOf'

/**
 * Draws what is shown with another theme, wherever its theme was chosen: the
 * presentation's item, or the topic (its passage, when that has its own).
 */
export async function chooseThemeForContent(
  holder: ThemeHolder,
  fromId: number,
  toId: number,
): Promise<void> {
  if (holder.kind === 'schedule') {
    const schedule = await getScheduleById(holder.scheduleId)
    const item = buildScheduleFlatItems(schedule?.items ?? [])[holder.itemIndex]
      ?.item
    if (
      !item ||
      !(await setScheduleItemTemplate(item.scheduleId, item.id, toId))
    )
      throw new Error(`No presentation item to give theme ${toId} to`)
    return
  }
  const topics = await getBibleTopics()
  const topic = topics.find(({ id }) => id === holder.topicId)
  if (topic?.templateId === fromId) await setTopicTemplate(topic.id, toId)
  else await setPassageTemplate(holder.topicId, holder.passage, toId)
}
