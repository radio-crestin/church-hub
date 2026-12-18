import { equipmentAddProfileTool } from './equipmentAddProfile'
import { equipmentGetProfileTool } from './equipmentGetProfile'
import { equipmentImportCalibrationTool } from './equipmentImportCalibration'
import { equipmentImportMicResponseTool } from './equipmentImportMicResponse'
import { equipmentListProfilesTool } from './equipmentListProfiles'
import { equipmentMicLibraryTool } from './equipmentMicLibrary'
import { equipmentMicResponseTool } from './equipmentMicResponse'
import { equipmentRemoveProfileTool } from './equipmentRemoveProfile'

/** The equipment tools: mic and speaker profiles, the mic library, response curves and calibrations (AI Mixing's equipment-tools). */
export const equipmentTools = [
  equipmentListProfilesTool,
  equipmentGetProfileTool,
  equipmentAddProfileTool,
  equipmentRemoveProfileTool,
  equipmentMicLibraryTool,
  equipmentMicResponseTool,
  equipmentImportCalibrationTool,
  equipmentImportMicResponseTool,
] as const
