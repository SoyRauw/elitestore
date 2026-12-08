import { Component } from 'react'

export default class ErrorBoundary extends Component {
  state = { hasError: false, error: null }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary:', error, info)
  }

  handleReload = () => {
    window.location.reload()
  }

  handleHome = () => {
    window.location.assign('/')
  }

  render() {
    if (!this.state.hasError) return this.props.children

    const message = String(this.state.error?.message || '')
    const isChunkError = /dynamically imported module|Loading chunk|Importing a module script failed/i.test(message)

    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          padding: '2rem',
          background: 'var(--color-cream, #faf6f2)',
          color: 'var(--color-dark, #3d232a)',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ maxWidth: 460, textAlign: 'center' }}>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.75rem' }}>
            {isChunkError ? 'La aplicación se actualizó' : 'Algo salió mal'}
          </h1>
          <p style={{ color: 'var(--color-dark-soft, #6b5560)', lineHeight: 1.6, marginBottom: '1.5rem' }}>
            {isChunkError
              ? 'Se descargó una versión nueva del sistema. Recarga para continuar.'
              : 'Ocurrió un error inesperado. Puedes recargar la página o volver al inicio.'}
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '0.7rem 1.2rem',
                background: '#c4788a',
                color: '#fff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Recargar
            </button>
            <button
              type="button"
              onClick={this.handleHome}
              style={{
                border: '1px solid #c4788a',
                borderRadius: 999,
                padding: '0.7rem 1.2rem',
                background: 'transparent',
                color: '#c4788a',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Ir al inicio
            </button>
          </div>
        </div>
      </div>
    )
  }
}
