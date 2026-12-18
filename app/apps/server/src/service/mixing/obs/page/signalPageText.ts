/** The phone flash page's words, in the browser's language (Romanian or English). */
export const SIGNAL_PAGE_TEXT = {
  en: {
    title: 'Church Hub · camera sync',
    heading: 'Camera sync test',
    hold: 'Hold this screen where every camera sees it, right next to the microphone that feeds the stream.',
    volume: 'Turn the volume up. On an iPhone, also turn the ringer on.',
    start: 'Start',
    starting: 'Starting the recording in OBS…',
    measuring: 'Measuring…',
    measured: 'Measured',
    measuredNote: 'Picture after sound, per camera. Apply it in Church Hub.',
    failed: 'The test did not work',
    cancelled: 'The test was cancelled',
    noAnswer: 'Church Hub did not answer.',
  },
  ro: {
    title: 'Church Hub · sincronizare camere',
    heading: 'Test de sincronizare a camerelor',
    hold: 'Ține ecranul acesta unde îl văd toate camerele, chiar lângă microfonul care intră în transmisie.',
    volume: 'Dă volumul tare. Pe iPhone, pornește și soneria.',
    start: 'Pornește',
    starting: 'OBS începe înregistrarea…',
    measuring: 'Se măsoară…',
    measured: 'Măsurat',
    measuredNote:
      'Cât întârzie imaginea față de sunet, pe fiecare cameră. Aplică rezultatul în Church Hub.',
    failed: 'Testul nu a reușit',
    cancelled: 'Testul a fost anulat',
    noAnswer: 'Church Hub nu a răspuns.',
  },
} as const

export type SignalPageLanguage = keyof typeof SIGNAL_PAGE_TEXT
