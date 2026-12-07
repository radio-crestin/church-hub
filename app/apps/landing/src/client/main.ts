import '../styles.css'

import { detectPlatform } from './detectPlatform'
import { setUpDownloads } from './downloads'
import { setUpStage } from './stage'
import { followSystemTheme } from './theme'

/** The landing page's only script: a few hundred bytes of behaviour. */
followSystemTheme()
setUpStage()
void setUpDownloads(detectPlatform())
