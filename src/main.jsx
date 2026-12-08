import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { useCartStore } from './store/cartStore'
import './styles/variables.css'
import './styles/globals.css'
import './lib/firebase'

// Fuerza la hidratación del carrito guardado en localStorage.
// Zustand 5 no siempre completa la hidratación automática en producción.
useCartStore.persist?.rehydrate?.()

// Si un chunk lazy desaparece por un deploy nuevo, Vite emite este evento.
// Recargamos una sola vez para evitar un bucle si el archivo sigue faltando.
const PRELOAD_RELOAD_KEY = 'elite-preload-reload-at'
window.addEventListener('vite:preloadError', (event) => {
  let last = 0
  try {
    last = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) || 0)
  } catch {
    // ignore
  }
  if (Date.now() - last < 15000) return
  event.preventDefault()
  try {
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(Date.now()))
  } catch {
    // ignore
  }
  window.location.reload()
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>,
)
