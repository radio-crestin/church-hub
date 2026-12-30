import { getDatabaseId } from '../../../../utils/databaseId'

/**
 * What Church Hub adds to the settings of a sound it makes in OBS, which
 * keeps it with the source: which Church Hub on this computer made it. By
 * where its data is, so a copy of that data is another Church Hub.
 */
export const obsMark = () => ({ church_hub: getDatabaseId() })
