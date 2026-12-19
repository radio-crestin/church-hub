import type { StageItemKind } from '../types'

interface StageItemShapeProps {
  kind: StageItemKind
}

/** A kind's mark in a 22 × 22 box centred on 11,11: a shape each, no icons. */
export function StageItemShape({ kind }: StageItemShapeProps) {
  switch (kind) {
    case 'singer':
    case 'speaker':
      return <circle cx={11} cy={11} r={5} className="fill-current" />
    case 'mic':
      return (
        <g strokeWidth="1.5" className="stroke-current" fill="none">
          <circle cx={11} cy={9} r={3} />
          <line x1={11} x2={11} y1={12} y2={17} />
        </g>
      )
    case 'pulpit':
      return (
        <rect
          x={6}
          y={6}
          width={10}
          height={10}
          rx={1.5}
          className="fill-current"
        />
      )
    case 'choir':
      return (
        <g className="fill-current">
          <circle cx={5.5} cy={12} r={2.5} />
          <circle cx={11} cy={9} r={2.5} />
          <circle cx={16.5} cy={12} r={2.5} />
        </g>
      )
    case 'instrument':
      return (
        <rect
          x={4.5}
          y={7}
          width={13}
          height={8}
          rx={2}
          strokeWidth="1.5"
          fill="none"
          className="stroke-current"
        />
      )
    case 'wedge':
      return <path d="M5 15 L17 15 L15 8 L7 8 Z" className="fill-current" />
    case 'main-speaker':
      return (
        <rect
          x={7}
          y={4}
          width={8}
          height={14}
          rx={1}
          className="fill-current"
        />
      )
    case 'camera':
      return (
        <path
          d="M4 7 H13 V15 H4 Z M13 11 L18 7.5 V14.5 Z"
          className="fill-current"
        />
      )
    default:
      return <path d="M11 5 L17 11 L11 17 L5 11 Z" className="fill-current" />
  }
}
