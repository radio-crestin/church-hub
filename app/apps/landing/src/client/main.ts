import '../styles.css'

import { setUpDownloads } from './downloads'
import { rememberLanguageChoice } from './language'
import { readPageData } from './pageData'
import { setUpStage } from './stage'
import { showStars } from './stars'
import { setUpStory } from './story'
import { followSystemTheme } from './theme'

/** The landing page's only script: a few kilobytes of behaviour. */
const data = readPageData()
followSystemTheme()
rememberLanguageChoice()
setUpStage()
setUpStory()
void setUpDownloads(data)
void showStars(data.text.stars)
