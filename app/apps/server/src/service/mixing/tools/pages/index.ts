import { appPageDeleteTool } from './appPageDelete'
import { appPageErrorTool } from './appPageError'
import { appPageHtmlTool } from './appPageHtml'
import { pageListTool } from './pageList'
import { pageLiveStartTool } from './pageLiveStart'
import { pageLiveStopTool } from './pageLiveStop'
import { pageOpenTool } from './pageOpen'
import { pageReadTool } from './pageRead'
import { pageRenderTool } from './pageRender'
import { pageShowTool } from './pageShow'

/** Pages: what an agent found, shown as an HTML page in the app. */
export const pagesTools = [
  pageShowTool,
  pageListTool,
  pageReadTool,
  pageOpenTool,
  pageRenderTool,
  pageLiveStartTool,
  pageLiveStopTool,
  appPageHtmlTool,
  appPageErrorTool,
  appPageDeleteTool,
] as const
