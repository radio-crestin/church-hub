import type { KnownMic } from './types'

/** Built-in measurement mics: datasheet values and the maker's calibration downloads. */
export const MEASUREMENT_MICS: KnownMic[] = [
  {
    name: 'Behringer ECM8000',
    purpose: 'measurement',
    aliases: ['ecm8000', 'ecm 8000', 'behringer ecm8000'],
    manufacturer: 'Behringer',
    model: 'ECM8000',
    micType: 'condenser',
    diaphragm: 'small',
    capsule: 'electret condenser',
    pattern: 'omnidirectional',
    polarPatterns: ['omni'],
    connection: 'xlr',
    frequencyRange: {
      minHz: 15,
      maxHz: 20000,
    },
    sensitivity: '-60 dB re 1 V/µbar (≈ -40 dBV/Pa, ~10 mV/Pa)',
    sensitivityDbvPerPa: -40,
    impedanceOhms: 600,
    phantomPower: {
      required: true,
      minVolts: 15,
      maxVolts: 48,
    },
    responseDeviations:
      'Uncalibrated units vary by a few dB above ~5 kHz, typically rising toward 10-15 kHz. Below 5 kHz it is close to flat, so low-frequency room work is reliable without a calibration file; treble EQ decisions need a per-unit calibration file.',
    typicalUses: [
      'acoustic measurement',
      'room equalization',
      'high-resolution studio recording',
      'live applications',
    ],
    frequencyResponse: {
      points: [
        [20, -1],
        [30, 0],
        [40, 0],
        [50, 0],
        [60, 0],
        [80, 0],
        [100, 0],
        [150, 0],
        [200, 0],
        [300, 0],
        [500, 0],
        [700, 0],
        [1000, 0],
        [1500, 0],
        [2000, 0],
        [3000, 0],
        [4000, 0],
        [5000, 2],
        [6000, 1],
        [8000, 2],
        [10000, 0],
        [12000, 1],
        [15000, 0],
        [20000, 0],
      ],
      source:
        'Behringer ECM8000 Quick Start Guide, frequency response chart, p. 1: https://cdn-media.empowertribe.com/6b94ba6c73134d639789cbff481c1fa6/QSG_BE_0506-AAA_ECM8000_WW.pdf',
      note: "Single on-axis curve (no distance given), read from the chart's vector path (±0.5 dB). A generic published curve, not a per-unit calibration.",
    },
    specSources: [
      'Behringer ECM8000 spec sheet v1.2 (2000)',
      'https://cdn-media.empowertribe.com/6b94ba6c73134d639789cbff481c1fa6/QSG_BE_0506-AAA_ECM8000_WW.pdf (Quick Start Guide p. 1-2)',
    ],
    calibrationDownloads: [
      {
        url: 'https://cdn-media.empowertribe.com/75a3c4566cb745758797e819d3ebc49f/ECM8000.zip',
        label:
          'Behringer generic ECM8000 calibration (ECM8000.zip: RTF + ODS, 20 Hz-22 kHz with phase)',
        type: 'generic',
        foundOn:
          'https://www.behringer.com/en/products/0506-AAA (Downloads tab)',
      },
    ],
    notes: 'Max SPL and self-noise are not specified by Behringer.',
  },
  {
    name: 'miniDSP UMIK-1',
    purpose: 'measurement',
    aliases: ['umik-1', 'umik1', 'minidsp umik-1', 'minidsp umik1'],
    manufacturer: 'miniDSP',
    model: 'UMIK-1',
    micType: 'condenser',
    capsule: 'electret condenser',
    pattern: 'omnidirectional',
    polarPatterns: ['omni'],
    connection: 'usb',
    frequencyRange: {
      minHz: 20,
      maxHz: 20000,
    },
    phantomPower: {
      required: false,
    },
    responseDeviations:
      'Each unit ships with an individual calibration file (download by serial number from miniDSP).',
    specSources: ['miniDSP UMIK-1 user manual'],
    notes:
      'USB mic: it is its own audio interface; it cannot play a test signal.',
  },
]
