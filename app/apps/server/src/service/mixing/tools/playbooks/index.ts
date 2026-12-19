import { appDeletePlaybookTool } from './appDeletePlaybook'
import { appDuplicatePlaybookTool } from './appDuplicatePlaybook'
import { appGetBuiltinPlaybookTool } from './appGetBuiltinPlaybook'
import { appKeepCustomizedPlaybookTool } from './appKeepCustomizedPlaybook'
import { appMarkPlaybookStepTool } from './appMarkPlaybookStep'
import { appNewPlaybookTemplateTool } from './appNewPlaybookTemplate'
import { appPlaybookInboxTool } from './appPlaybookInbox'
import { appResetPlaybookTool } from './appResetPlaybook'
import { askUserTool } from './askUser'
import { createPlaybookTool } from './createPlaybook'
import { getPlaybookTool } from './getPlaybook'
import { listPlaybooksTool } from './listPlaybooks'
import { playbookProgressTool } from './playbookProgress'
import { playbookStatusTool } from './playbookStatus'
import { updatePlaybookTool } from './updatePlaybook'

/** Playbooks: AI Mixing's playbook tools, one per file. */
export const playbooksTools = [
  listPlaybooksTool,
  getPlaybookTool,
  createPlaybookTool,
  updatePlaybookTool,
  playbookProgressTool,
  playbookStatusTool,
  askUserTool,
  appPlaybookInboxTool,
  appMarkPlaybookStepTool,
  appGetBuiltinPlaybookTool,
  appDuplicatePlaybookTool,
  appResetPlaybookTool,
  appKeepCustomizedPlaybookTool,
  appDeletePlaybookTool,
  appNewPlaybookTemplateTool,
] as const
