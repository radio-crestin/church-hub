import { Component, type ErrorInfo, type ReactNode } from 'react'

import { captureError } from '~/utils/error-handler'
import { createLogger } from '~/utils/logger'
import { View3dUnavailable } from './View3dUnavailable'
import { No3dGraphicsError } from '../../view3d/No3dGraphicsError'

const logger = createLogger('mixing:rooms:3d')

interface View3dBoundaryProps {
  children: ReactNode
  onShowPlan: () => void
}

interface View3dBoundaryState {
  failure: 'graphics' | 'load' | null
}

/**
 * Keeps a 3D view that can't start (no WebGL, its chunk not loaded) inside
 * its tab: the rest of Mixing goes on, and the tab says why and leads to the plan.
 */
export class View3dBoundary extends Component<
  View3dBoundaryProps,
  View3dBoundaryState
> {
  state: View3dBoundaryState = { failure: null }

  static getDerivedStateFromError(error: unknown): View3dBoundaryState {
    return {
      failure: error instanceof No3dGraphicsError ? 'graphics' : 'load',
    }
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    // No WebGL is the computer's, not a bug: a warning, not a report.
    if (error instanceof No3dGraphicsError) {
      logger.warn('3D view off: no WebGL', error.cause)
      return
    }
    captureError(error, {
      source: 'react-error-boundary',
      component: 'View3dBoundary',
      componentStack: info.componentStack ?? undefined,
    })
  }

  render(): ReactNode {
    const { failure } = this.state
    if (!failure) return this.props.children
    return (
      <View3dUnavailable failure={failure} onShowPlan={this.props.onShowPlan} />
    )
  }
}
