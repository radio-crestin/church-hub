import { appSignalSessionsTool } from './appSignalSessions'
import { inputListenTool } from './inputListen'
import { signalPhoneCheckTool } from './signalPhoneCheck'
import { signalPhoneStartTool } from './signalPhoneStart'
import { signalPhoneSummaryTool } from './signalPhoneSummary'
import { signalPhoneUpdateTool } from './signalPhoneUpdate'
import { signalPlayTool } from './signalPlay'

/** Test signals into channels, the phone test-signal page and the phone line check (AI Mixing's ringout-tools, its signal_* part). */
export const signalTools = [
  signalPlayTool,
  inputListenTool,
  signalPhoneStartTool,
  signalPhoneCheckTool,
  signalPhoneSummaryTool,
  signalPhoneUpdateTool,
  appSignalSessionsTool,
] as const
