// What fake-claude-stream.mjs asks or shows with a component (CH-337), by
// the word in the message: the tool and its input.
const KICK = {
  type: 'mic-placement',
  source: 'kick',
  label: 'Kick drum',
  mic: { model: 'Beta 52A', type: 'dynamic', pattern: 'supercardioid' },
  distanceCm: 5,
  offAxisDeg: 20,
  offsetCm: 6,
  aimAt: 'Halfway between the beater and the shell',
  note: 'Inside the port for more attack, less boom.',
}

const SPACING = `import { useState } from 'react'
export default function App({ data }: { data: { gaps: number[] } }) {
  const [gap, setGap] = useState(data.gaps[0])
  return (
    <div className="flex flex-col gap-3 p-1">
      <p className="text-sm text-fg-label bg-gray-800">Spacing: {gap} m</p>
      <div className="flex gap-2">
        {data.gaps.map((each) => (
          <button key={each} className="min-h-11 rounded-md border border-line px-4 text-fg" onClick={() => setGap(each)}>
            {each} m
          </button>
        ))}
      </div>
      <button className="min-h-11 rounded-md bg-primary px-4 text-white" onClick={() => churchHub.answer(gap + ' m apart')}>
        Use {gap} m
      </button>
    </div>
  )
}`

// Tries every way out of its frame and answers with what happened.
const ESCAPE = `import { useEffect, useState } from 'react'
export default function App({ data }: { data: { url: string } }) {
  const [tried, setTried] = useState('Trying')
  useEffect(() => {
    const found: string[] = []
    try { found.push(window.parent.document.title ? 'parent open' : 'parent open') } catch { found.push('parent blocked') }
    try { localStorage.getItem('church-hub-language'); found.push('storage open') } catch { found.push('storage blocked') }
    try { found.push(document.cookie ? 'cookie open' : 'cookie empty') } catch { found.push('cookie blocked') }
    fetch(data.url).then(
      () => 'fetch open',
      () => 'fetch blocked',
    ).then((fetched) => {
      const all = [...found, fetched].join(', ')
      setTried(all)
      churchHub.answer(all)
    })
  }, [])
  return (
    <div className="flex flex-col gap-2">
      <img src={data.url + '?image'} alt="" />
      <p className="text-sm text-fg">{tried}</p>
    </div>
  )
}`

const BROKEN = `export default function App() {
  throw new Error('the component broke on purpose')
}`

// A loop that never ends: its loop guard stops it after 500 ms.
const LOOP = `export default function App() {
  let turns = 0
  while (true) turns++
  return <p className="text-sm text-fg">{turns}</p>
}`

// One that leaves for a web page once drawn (CSP can't stop navigation).
const NAVIGATE = `import { useEffect } from 'react'
export default function App({ data }: { data: { url: string } }) {
  useEffect(() => {
    location.href = data.url + '?typed=secret'
  }, [])
  return <p className="text-sm text-fg">Leaving</p>
}`

// The other predefined components, as the know-how shows them: the ones
// that answer as ask_user's ui, the others explained with show_ui.
const PREDEFINED = {
  stageui: [
    'ask_user',
    {
      question: 'Where does the choir stand?',
      ui: {
        type: 'stage-position',
        widthM: 8,
        depthM: 5,
        pick: true,
        items: [
          { label: 'Pulpit', kind: 'pulpit', x: 4, y: 1 },
          {
            label: 'Main L',
            kind: 'main-speaker',
            x: 0.5,
            y: 0,
            highlight: true,
          },
        ],
      },
    },
  ],
  cardsui: [
    'ask_user',
    {
      question: 'How do we stop the feedback?',
      ui: {
        type: 'choice-cards',
        cards: [
          {
            label: 'Lower the wedge',
            description: 'Quickest',
            details: ['−3 dB on bus 1'],
            recommended: true,
          },
          {
            label: 'Notch 2.5 kHz',
            description: 'Keeps the level',
            details: ['−6 dB, Q 8 on bus 1'],
          },
        ],
      },
    },
  ],
  numberui: [
    'ask_user',
    {
      question: 'How loud should the band be?',
      ui: {
        type: 'number',
        label: 'Band level',
        min: 80,
        max: 100,
        step: 1,
        value: 92,
        unit: 'dB SPL',
      },
    },
  ],
  equi: [
    'show_ui',
    {
      text: 'This is the vocal EQ I set.',
      ui: {
        type: 'eq-curve',
        label: 'Lead vocal',
        before: [{ f: 300, g: 0, q: 1 }],
        bands: [
          { type: 'highpass', f: 100, q: 0.7 },
          { f: 300, g: -3, q: 1.4 },
          { type: 'highshelf', f: 8000, g: 2 },
        ],
      },
    },
  ],
  levelui: [
    'show_ui',
    {
      text: 'The main peaks are a bit hot.',
      ui: {
        type: 'level-target',
        label: 'Main peaks',
        unit: 'dBFS',
        value: -3,
        min: -12,
        max: -6,
      },
    },
  ],
  beforeafterui: [
    'show_ui',
    {
      text: 'What I changed on the lead vocal.',
      ui: {
        type: 'before-after',
        rows: [
          { name: 'HPF', before: 'Off', after: '100 Hz' },
          { name: 'Gain', before: '+42 dB', after: '+36 dB' },
        ],
      },
    },
  ],
}

/** The tool and input for a word in the message, or null. `serverUrl`: Church Hub's own, read only for the escape and navigation probes. */
export function questionUiCall(text, serverUrl) {
  if (/\bmicui\b/.test(text)) {
    return [
      'ask_user',
      {
        question: 'Is the kick mic placed like this?',
        header: 'Kick mic',
        options: [
          {
            label: 'Yes, it is (Recommended)',
            description: 'I check its level.',
          },
          { label: 'Not yet', description: 'I wait.' },
        ],
        ui: KICK,
      },
    ]
  }
  if (/\bshowui\b/.test(text)) {
    return ['show_ui', { text: 'Place the kick mic like this.', ui: KICK }]
  }
  for (const [word, call] of Object.entries(PREDEFINED)) {
    if (new RegExp(`\\b${word}\\b`).test(text)) return call
  }
  if (/\bcustomui\b/.test(text)) {
    return [
      'ask_user',
      {
        question: 'How far apart are the choir mics?',
        ui: {
          type: 'custom',
          title: 'Choir mic spacing',
          data: { gaps: [1, 1.5, 2] },
          tsx: SPACING,
        },
      },
    ]
  }
  if (/\bescapeui\b/.test(text)) {
    return [
      'ask_user',
      {
        question: 'What could the component reach?',
        ui: {
          type: 'custom',
          title: 'Escape test',
          data: { url: new URL('/api/escape-probe', serverUrl()).href },
          tsx: ESCAPE,
        },
      },
    ]
  }
  if (/\bloopui\b/.test(text)) {
    return [
      'ask_user',
      {
        question: 'Does the looping one stop?',
        ui: { type: 'custom', title: 'Looping component', tsx: LOOP },
      },
    ]
  }
  if (/\bnavui\b/.test(text)) {
    return [
      'ask_user',
      {
        question: 'Does the leaving one close?',
        ui: {
          type: 'custom',
          title: 'Leaving component',
          data: { url: new URL('/api/nav-probe', serverUrl()).href },
          tsx: NAVIGATE,
        },
      },
    ]
  }
  if (/\bbrokenui\b/.test(text)) {
    return [
      'ask_user',
      {
        question: 'Does the broken one show its fallback?',
        ui: { type: 'custom', title: 'Broken component', tsx: BROKEN },
      },
    ]
  }
  return null
}
