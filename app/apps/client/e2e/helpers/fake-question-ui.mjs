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

/** The tool and input for a word in the message, or null. `serverUrl`: Church Hub's own, read only for the escape probe. */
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
