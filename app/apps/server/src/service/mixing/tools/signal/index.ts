import { appSignalSessionsTool } from './appSignalSessions'
import { signalPhoneCheckTool } from './signalPhoneCheck'
import { signalPhoneStartTool } from './signalPhoneStart'
import { signalPhoneSummaryTool } from './signalPhoneSummary'
import { signalPhoneUpdateTool } from './signalPhoneUpdate'

/** The phone test-signal page and the phone line check (AI Mixing's ringout-tools, its signal_phone_* part). */
export const signalTools = [
  signalPhoneStartTool,
  signalPhoneCheckTool,
  signalPhoneSummaryTool,
  signalPhoneUpdateTool,
  appSignalSessionsTool,
] as const
