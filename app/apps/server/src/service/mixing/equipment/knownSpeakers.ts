import type { KnownSpeaker } from './types'

/** Built-in speakers: datasheet values checked against the maker's pages and guides (sources in specSources). */
export const KNOWN_SPEAKERS: KnownSpeaker[] = [
  {
    name: 'Behringer B215D',
    aliases: [
      'b215d',
      'behringer b215d',
      'eurolive b215d',
      'behringer eurolive b215d',
    ],
    manufacturer: 'Behringer',
    model: 'Eurolive B215D',
    amplification: 'active',
    category: 'full-range',
    drivers: [
      {
        role: 'woofer',
        sizeInches: 15,
      },
      {
        role: 'compression-driver',
        sizeInches: 1.35,
        description: 'on an exponential horn',
      },
    ],
    frequencyRangeStated: '65 Hz - 20 kHz (tolerance not stated)',
    maxSplDb: 126,
    maxSplNote: '@ 1 m',
    amplifierPower: '345 W RMS / 550 W peak, bi-amped Class-D',
    crossover: {
      frequenciesHz: [1900],
    },
    weightKg: 20.5,
    dimensionsMm: '690 x 440 x 335',
    specSources: [
      'behringer.com B215D product page',
      'adorama.com B215D listing',
    ],
    notes:
      'Behringer does not publish the horn coverage angles; one retailer lists 55 Hz as the low limit.',
  },
  {
    name: 'Alto Professional TX208',
    aliases: [
      'tx208',
      'alto tx208',
      'alto professional tx208',
      'alto tx 208',
      'tx208xus',
    ],
    manufacturer: 'Alto Professional',
    model: 'TX208',
    amplification: 'active',
    category: 'full-range',
    drivers: [
      {
        role: 'woofer',
        sizeInches: 8,
        description: '1.5-inch voice coil, ported cabinet',
      },
      {
        role: 'compression-driver',
        sizeInches: 1,
        description: 'titanium diaphragm, 1-inch voice coil, on a 90 x 60 horn',
      },
    ],
    frequencyRange3Db: {
      minHz: 75,
      maxHz: 20000,
    },
    maxSplDb: 113,
    maxSplNote: '@ 1 m',
    dispersion: {
      horizontalDeg: 90,
      verticalDeg: 60,
    },
    amplifierPower:
      '300 W peak (200 W LF + 100 W HF) / 150 W continuous (100 W LF + 50 W HF), bi-amped Class-D',
    crossover: {
      frequenciesHz: [2500],
      note: 'active',
    },
    dspControls: [
      'Volume knob with separate line and mic scales (no mic/line switch)',
      'Analog limiter/compressor (overload) and thermal protection; clip/limit LED',
    ],
    weightKg: 6.3,
    dimensionsMm: '422 x 272 x 252',
    mounting:
      'Pole socket (36 mm per the user guide); trapezoidal multi-angle cabinet for upright main use or as a wedge monitor',
    specSources: [
      'altoprofessional.com TX208 product page (Tech Information)',
      'Alto TX2 Series User Guide v1.2, Technical Specifications (altoprofessional.com/downloads/TX2_Series_-_User_Guide_-_v1.2.pdf, Internet Archive copy)',
    ],
    notes:
      'Horn coverage is stated as 90° H x 60° V nominal. Alto does not state −10 dB limits or the wedge tilt angle. The user guide gives the depth as 9.7" and the product page 9.9"; both give 252 mm. Not the older TX8 (TX series) or the later TX308/TX408, which have different specs.',
  },
  {
    name: 'Alto Professional TX210',
    aliases: [
      'tx210',
      'alto tx210',
      'alto professional tx210',
      'alto tx 210',
      'tx210xus',
    ],
    manufacturer: 'Alto Professional',
    model: 'TX210',
    amplification: 'active',
    category: 'full-range',
    drivers: [
      {
        role: 'woofer',
        sizeInches: 10,
        description: '1.5-inch voice coil, ported cabinet',
      },
      {
        role: 'compression-driver',
        sizeInches: 1,
        description: 'titanium diaphragm, 1-inch voice coil, on a 90 x 60 horn',
      },
    ],
    frequencyRange3Db: {
      minHz: 75,
      maxHz: 20000,
    },
    maxSplDb: 116,
    maxSplNote: '@ 1 m',
    dispersion: {
      horizontalDeg: 90,
      verticalDeg: 60,
    },
    amplifierPower:
      '300 W peak (200 W LF + 100 W HF) / 150 W continuous (100 W LF + 50 W HF), bi-amped Class-D',
    crossover: {
      frequenciesHz: [2500],
      note: 'active',
    },
    dspControls: [
      'Volume knob with separate line and mic scales (no mic/line switch)',
      'Analog limiter/compressor (overload) and thermal protection; clip/limit LED',
    ],
    weightKg: 7.6,
    dimensionsMm: '462 x 287 x 277',
    mounting:
      'Pole socket (36 mm per the user guide); trapezoidal multi-angle cabinet for upright main use or as a wedge monitor',
    specSources: [
      'altoprofessional.com TX210 product page (Tech Information)',
      'Alto TX2 Series User Guide v1.2, Technical Specifications (altoprofessional.com/downloads/TX2_Series_-_User_Guide_-_v1.2.pdf, Internet Archive copy)',
    ],
    notes:
      'Horn coverage is stated as 90° H x 60° V nominal. Alto does not state −10 dB limits or the wedge tilt angle; there is no contour/EQ switch on this model. Retailers disagree with Alto: bax-shop.co.uk lists it as 280 W (140 W RMS), and other listings give 113 dB max SPL or an 8-inch woofer (those are TX208 figures). Alto says 300 W peak / 150 W continuous, 116 dB and a 10-inch woofer. Not the older TX10 (TX series) or the later TX310/TX410.',
  },
  {
    name: 'Alto Professional TX212',
    aliases: [
      'tx212',
      'alto tx212',
      'alto professional tx212',
      'alto tx 212',
      'tx212xus',
    ],
    manufacturer: 'Alto Professional',
    model: 'TX212',
    amplification: 'active',
    category: 'full-range',
    drivers: [
      {
        role: 'woofer',
        sizeInches: 12,
        description: '2-inch voice coil, ported cabinet',
      },
      {
        role: 'compression-driver',
        sizeInches: 1,
        description: 'neodymium, 1-inch voice coil, on a 90 x 60 horn',
      },
    ],
    frequencyRange3Db: {
      minHz: 70,
      maxHz: 20000,
    },
    maxSplDb: 118,
    maxSplNote: '@ 1 m',
    dispersion: {
      horizontalDeg: 90,
      verticalDeg: 60,
    },
    amplifierPower:
      '600 W peak (400 W LF + 200 W HF) / 300 W continuous (200 W LF + 100 W HF), bi-amped Class-D',
    crossover: {
      frequenciesHz: [2500],
      note: 'active',
    },
    dspControls: [
      'Contour switch: +3 dB low- and high-frequency boost (off = flatter, for live use or maximum output)',
      'Mic/Line input selector switch',
      'Ground-lift switch',
      'Analog limiter/compressor (overload) and thermal protection; signal/limit LED',
    ],
    weightKg: 14.2,
    dimensionsMm: '602 x 381 x 348',
    mounting:
      'Pole socket (36 mm per the user guide); trapezoidal multi-angle cabinet for upright main use or as a wedge monitor',
    specSources: [
      'altoprofessional.com TX212 product page (Tech Information)',
      'Alto TX2 Series User Guide v1.2, Technical Specifications (altoprofessional.com/downloads/TX2_Series_-_User_Guide_-_v1.2.pdf, Internet Archive copy)',
    ],
    notes:
      'Horn coverage is stated as 90° H x 60° V nominal. Alto does not state −10 dB limits or the wedge tilt angle. Input is an XLR/TRS combo. One bax-shop listing gives a 110-119 dB SPL range and one French retailer 150 W RMS; Alto says 118 dB @ 1 m and 300 W continuous. Not the TX212S subwoofer.',
  },
  {
    name: 'Alto Professional TX215',
    aliases: [
      'tx215',
      'alto tx215',
      'alto professional tx215',
      'alto tx 215',
      'tx215xus',
    ],
    manufacturer: 'Alto Professional',
    model: 'TX215',
    amplification: 'active',
    category: 'full-range',
    drivers: [
      {
        role: 'woofer',
        sizeInches: 15,
        description: '2-inch voice coil, ported cabinet',
      },
      {
        role: 'compression-driver',
        sizeInches: 1,
        description: 'neodymium, 1-inch voice coil, on a 90 x 60 horn',
      },
    ],
    frequencyRange3Db: {
      minHz: 65,
      maxHz: 20000,
    },
    maxSplDb: 119,
    maxSplNote: '@ 1 m',
    dispersion: {
      horizontalDeg: 90,
      verticalDeg: 60,
    },
    amplifierPower:
      '600 W peak (400 W LF + 200 W HF) / 300 W continuous (200 W LF + 100 W HF), bi-amped Class-D',
    crossover: {
      frequenciesHz: [2200],
      note: 'active',
    },
    dspControls: [
      'Contour switch: +3 dB low- and high-frequency boost (off = flatter, for live use or maximum output)',
      'Mic/Line input selector switch',
      'Ground-lift switch',
      'Analog limiter/compressor (overload) and thermal protection; signal/limit LED',
    ],
    weightKg: 14.7,
    dimensionsMm: '627 x 386 x 371',
    mounting:
      'Pole socket (36 mm per the user guide); trapezoidal multi-angle cabinet for upright main use or as a wedge monitor',
    specSources: [
      'altoprofessional.com TX215 product page (Tech Information)',
      'Alto TX2 Series User Guide v1.2, Technical Specifications (altoprofessional.com/downloads/TX2_Series_-_User_Guide_-_v1.2.pdf, Internet Archive copy)',
    ],
    notes:
      'Horn coverage is stated as 90° H x 60° V nominal. Alto does not state −10 dB limits or the wedge tilt angle. Input is an XLR/TRS combo. bax-shop lists 15 kg; Alto says 14.67 kg (32.34 lb).',
  },
  {
    name: 'Behringer F1220D',
    aliases: [
      'f1220d',
      'behringer f1220d',
      'eurolive f1220d',
      'behringer eurolive f1220d',
    ],
    manufacturer: 'Behringer',
    model: 'Eurolive F1220D',
    amplification: 'active',
    category: 'stage-monitor',
    drivers: [
      {
        role: 'woofer',
        sizeInches: 12,
        description: 'long-excursion',
      },
      {
        role: 'compression-driver',
        sizeInches: 3,
        description:
          'the QSG calls it a 3" tweeter; the product page calls it a 3" compression driver on a custom horn',
      },
    ],
    frequencyRangeStated: '45 Hz - 18 kHz (tolerance not stated)',
    amplifierPower:
      '250 W max (rated independent of limiters and driver protection), bi-amped Class-D',
    crossover: {
      frequenciesHz: [2000],
      note: 'active',
    },
    dspControls: [
      '3-band EQ: high 12 kHz, mid 2.5 kHz, low 80 Hz, ±15 dB each',
      'Feedback filter (notch): 350 Hz - 6 kHz, 15 dB cut, Q 20',
      'Dual-controlled limiter',
      'Level control for mic and line inputs; mix/link output',
    ],
    weightKg: 10.7,
    dimensionsMm: '238 x 500 x 354',
    mounting:
      'Floor wedge; the QSG lists mounting as "Dual-angle 30 mm pole mount socket" (no angles given), the product page a 35 mm pole socket',
    specSources: [
      'Behringer F1220D Quick Start Guide, specifications table (media.music-group.com/media/PLM/data/docs/P0B1L/F1220D_QSG_JP.pdf, 2019, Internet Archive copy)',
      'behringer.com F1220D product page (behringer.com/en/products/0315-AAO)',
    ],
    notes:
      'Behringer does not publish horn coverage angles ("ultra-wide dispersion" only), max SPL, sensitivity or the wedge angles, and gives the frequency range without a tolerance. Retailers disagree: thomann lists 45 Hz - 18 kHz as −3 dB and a 1" HF driver, equipboard lists 128 dB max SPL and 45 Hz - 20 kHz, bax-shop 11 kg. None of these come from Behringer; the maker\'s figures are used (no SPL, no tolerance, 3" HF, 10.7 kg).',
  },
  {
    name: 'Behringer F1320D',
    aliases: [
      'f1320d',
      'behringer f1320d',
      'eurolive f1320d',
      'behringer eurolive f1320d',
    ],
    manufacturer: 'Behringer',
    model: 'Eurolive F1320D',
    amplification: 'active',
    category: 'stage-monitor',
    drivers: [
      {
        role: 'woofer',
        sizeInches: 12,
        description: 'long-excursion',
      },
      {
        role: 'compression-driver',
        sizeInches: 1,
        description: 'on a custom horn',
      },
    ],
    frequencyRange10Db: {
      minHz: 60,
      maxHz: 16000,
    },
    maxSplDb: 115,
    maxSplNote:
      '@ 1 m; the datasheet gives "115 dB / 118 dB (half space)", 118 dB being the half-space (on the floor) figure',
    amplifierPower:
      'LF 160 W RMS @ 1% THD / 225 W peak, HF 40 W RMS @ 1% THD / 72 W peak (both into 8 Ω), bi-amped Class-D; 300 W total',
    dspControls: [
      '3-band EQ: high shelf 12 kHz, mid peak 2.5 kHz, low shelf 80 Hz, ±15 dB each',
      'Feedback filter (notch) with on/off switch: 300 Hz - 6 kHz, up to 15 dB cut, Q 20',
      'Optical limiter',
      'Level control (left half attenuates line, right half raises mic); XLR link output',
    ],
    weightKg: 15,
    dimensionsMm: '360 x 580 x 406',
    mounting: 'Floor wedge (angle not stated); 35 mm pole socket for PA use',
    specSources: [
      'Behringer F1320D Quick Start Guide, specifications (mediadl.musictribe.com/media/PLM/data/docs/P0AA9/QSG_BE_0315-AAL_F1320D_WW.pdf, Internet Archive copy)',
      'Behringer F1320D User Manual (mediadl.musictribe.com/media/PLM/data/docs/P0AA9/F1320D_M_EN.pdf, Internet Archive copy)',
      'behringer.com F1320D product page (behringer.com/en/products/0315-AAL)',
    ],
    notes:
      'Behringer does not publish horn coverage angles ("ultra-wide dispersion" only), the crossover frequency, sensitivity or the wedge angle. The behringer.com page contradicts itself: its new summary says 13" woofer, 1.35" titanium driver, 7-band EQ and phantom-powered mic inputs, while its title, body text, QSG and manual say 12", 1", 3-band EQ and one mic/line input; the QSG and manual are used. Weight: QSG and manual 15 kg, the product page body 18 kg (40 lb), retailers (thomann, greentoe) 15.7 kg; the QSG figure is used. Max SPL: adorama lists 115 dB and thomann 118 dB; both are the datasheet figures (118 dB = half space).',
  },
]
