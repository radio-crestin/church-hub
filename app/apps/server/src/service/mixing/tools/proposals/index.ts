import { appProposalDecideTool } from './appProposalDecide'
import { appProposalsApplyAllTool } from './appProposalsApplyAll'
import { proposalListTool } from './proposalList'
import { proposalSaveTool } from './proposalSave'

/** Agents' saved proposals: proposed by an agent, applied or dismissed by a person. */
export const proposalsTools = [
  proposalSaveTool,
  proposalListTool,
  appProposalDecideTool,
  appProposalsApplyAllTool,
] as const
