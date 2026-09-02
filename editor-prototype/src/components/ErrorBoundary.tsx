/**
 * ErrorBoundary · 捕获子组件树渲染错误，防止整应用白屏
 */
import React, { Component, ErrorInfo, ReactNode } from 'react'

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0, 0, 0, 0.6)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 10000,
}

const cardStyle: React.CSSProperties = {
  background: '#fff',
  borderRadius: 12,
  padding: 32,
  maxWidth: 480,
  width: '90%',
  boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
  textAlign: 'center',
}

const btnStyle: React.CSSProperties = {
  background: '#5FB7C4',
  color: '#fff',
  border: 'none',
  padding: '10px 24px',
  borderRadius: 8,
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
}

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, error: null }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error.message, info.componentStack)
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div style={overlayStyle}>
          <div style={cardStyle}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>⚠️</div>
            <h2 style={{ color: '#D4453A', margin: '0 0 12px', fontSize: 20 }}>应用遇到错误</h2>
            <p style={{ color: '#555', margin: '0 0 24px', lineHeight: 1.6, fontSize: 14 }}>
              {this.state.error?.message || '未知错误'}
              <br />
              请刷新页面重试。
            </p>
            <button
              style={btnStyle}
              onClick={() => window.location.reload()}
              onMouseEnter={e => (e.currentTarget.style.background = '#4a9fad')}
              onMouseLeave={e => (e.currentTarget.style.background = '#5FB7C4')}
            >
              刷新页面
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
