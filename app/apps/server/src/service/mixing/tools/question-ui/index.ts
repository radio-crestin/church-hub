import { appUiHtmlTool } from './appUiHtml'
import { showUiTool } from './showUi'

/** Question UI: components an agent shows in a chat (ask_user's `ui` is the other way). */
export const questionUiTools = [showUiTool, appUiHtmlTool] as const
