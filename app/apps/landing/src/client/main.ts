import '../styles.css'

import { setUpDownloadMenus } from './downloadMenu'
import { setUpDownloads } from './downloads'
import { rememberLanguageChoice } from './language'
import { setUpNavigation } from './navigation'
import { readPageData } from './pageData'
import { showStars } from './stars'
import { setUpStory } from './story'
import { followSystemTheme } from './theme'
import { setUpTour } from './tour'

/** The landing page's only script: a few kilobytes of behaviour. */
const data = readPageData()
followSystemTheme()
rememberLanguageChoice()
setUpNavigation()
setUpDownloadMenus()
setUpTour()
setUpStory()
void setUpDownloads(data)
void showStars(data.text.stars)
